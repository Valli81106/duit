import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "../utils/id";
import * as driver from "./driver";
import { storePhoto } from "./media";
import {
  DEVICE_SCOPE,
  Journal,
  JournalEvent,
  JournalRevision,
  Photo,
  StoredRecord,
} from "./types";
import { MIN_DAY, normalizeDay } from "./dates";
let queue: Promise<unknown> = Promise.resolve();
export function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const pending = queue.catch(() => {}).then(operation);
  queue = pending;
  return pending;
}
const listeners = new Set<() => void>();
export const subscribeJournal = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const notifyJournal = () => listeners.forEach((listener) => listener());
export const emptyJournal = (day: string): Journal => ({
  day,
  text: "",
  photos: [],
  revision: "",
  updatedAt: "",
  synced: false,
});
const record = (
  scope: string,
  kind: string,
  id: string,
  data: unknown,
): StoredRecord => ({ scope, kind, id, data });
export async function getJournal(scope: string, day: string): Promise<Journal> {
  return (
    (await driver.read<Journal>(scope, "journal", day)) ?? emptyJournal(day)
  );
}
export async function listJournals(scope: string): Promise<Journal[]> {
  return driver.list(scope, "journal");
}
export async function listEvents(scope: string): Promise<JournalEvent[]> {
  return driver.list(scope, "event");
}
export async function saveJournal(
  scope: string,
  entry: Journal,
): Promise<Journal> {
  return serialized(async () => {
    const current = await getJournal(scope, entry.day);
    if (
      current.text === entry.text &&
      JSON.stringify(current.photos) === JSON.stringify(entry.photos)
    )
      return current;
    const revision = {
      ...entry,
      revision: randomUUID(),
      updatedAt: new Date().toISOString(),
      synced: false,
    };
    let deviceId = await driver.read<string>(DEVICE_SCOPE, "meta", "device-id");
    if (!deviceId) {
      deviceId = randomUUID();
      await driver.commit([
        record(DEVICE_SCOPE, "meta", "device-id", deviceId),
      ]);
    }
    await driver.commit([
      record(scope, "journal", entry.day, revision),
      record(scope, "revision", revision.revision, { ...revision, deviceId }),
    ]);
    notifyJournal();
    return revision;
  });
}
export async function saveEvent(
  scope: string,
  event: JournalEvent,
): Promise<void> {
  return serialized(async () => {
    const updated = {
      ...event,
      revision: randomUUID(),
      updatedAt: new Date().toISOString(),
      synced: false,
    };
    await driver.commit([
      record(scope, "event", event.id, updated),
      record(scope, "event-revision", updated.revision, updated),
    ]);
    notifyJournal();
  });
}
export async function pendingRevisions(
  scope: string,
): Promise<JournalRevision[]> {
  return (await driver.list<JournalRevision>(scope, "revision"))
    .filter((entry) => !entry.synced)
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
}
export async function markRevisionSynced(
  scope: string,
  id: string,
): Promise<void> {
  return serialized(async () => {
    const revision = await driver.read<JournalRevision>(scope, "revision", id);
    if (!revision) return;
    const rows = [record(scope, "revision", id, { ...revision, synced: true })];
    const current = await getJournal(scope, revision.day);
    if (current.revision === id)
      rows.push(
        record(scope, "journal", revision.day, { ...current, synced: true }),
      );
    await driver.commit(rows);
    notifyJournal();
  });
}
export async function applyRemoteJournal(
  scope: string,
  entry: Journal,
): Promise<void> {
  return serialized(async () => {
    const current = await getJournal(scope, entry.day);
    if (
      current.revision === entry.revision ||
      (current.revision && !current.synced)
    )
      return;
    await driver.commit([
      record(scope, "journal", entry.day, { ...entry, synced: true }),
    ]);
    notifyJournal();
  });
}
export async function markEventSynced(
  scope: string,
  id: string,
  updatedAt: string,
): Promise<void> {
  return serialized(async () => {
    const current = await driver.read<JournalEvent>(scope, "event", id);
    if (current?.updatedAt === updatedAt)
      await driver.commit([
        record(scope, "event", id, { ...current, synced: true }),
      ]);
  });
}
export async function applyRemoteEvent(
  scope: string,
  event: JournalEvent,
): Promise<void> {
  return serialized(async () => {
    const current = await driver.read<JournalEvent>(scope, "event", event.id);
    if (current && !current.synced) return;
    if (current?.updatedAt === event.updatedAt) return;
    await driver.commit([
      record(scope, "event", event.id, { ...event, synced: true }),
    ]);
    notifyJournal();
  });
}
export async function claimDeviceData(scope: string): Promise<void> {
  return serialized(async () => {
    if (await driver.read(DEVICE_SCOPE, "meta", "claimed")) return;
    const rows: StoredRecord[] = [];
    for (const kind of ["journal", "revision", "event", "event-revision"]) {
      const entries = await driver.list<Record<string, unknown>>(
        DEVICE_SCOPE,
        kind,
      );
      for (const entry of entries) {
        const id =
          kind === "journal"
            ? String(entry.day)
            : kind === "revision"
              ? String(entry.revision)
              : kind === "event"
                ? String(entry.id)
                : String(entry.revision);
        rows.push(record(scope, kind, id, entry));
      }
    }
    rows.push(record(DEVICE_SCOPE, "meta", "claimed", scope));
    await driver.commit(rows);
    notifyJournal();
  });
}
let migration: Promise<void> | undefined;
export function migrateLegacy(): Promise<void> {
  return (
    migration ??
    (migration = (async () => {
      if (await driver.read(DEVICE_SCOPE, "meta", "legacy-v1")) return;
      const keys = (await AsyncStorage.getAllKeys()).filter((key) =>
        key.startsWith("log-"),
      );
      for (const key of keys) {
        const raw = await AsyncStorage.getItem(key);
        if (!raw) continue;
        const legacy = JSON.parse(raw);
        const day = normalizeDay(legacy.dateKey ?? key.slice(4));
        if (day < MIN_DAY || (await getJournal(DEVICE_SCOPE, day)).revision)
          continue;
        const photos: Photo[] = [];
        for (const uri of legacy.media ?? []) {
          const id = randomUUID();
          const photo: Photo = {
            id,
            fileName: `${id}.jpg`,
            mimeType: "image/jpeg",
          };
          try {
            await storePhoto(uri, photo);
          } catch {
            photo.missing = true;
            photo.legacySource = uri;
          }
          photos.push(photo);
        }
        await saveJournal(DEVICE_SCOPE, {
          ...emptyJournal(day),
          text: legacy.text ?? "",
          photos,
        });
      }
      const events = JSON.parse(
        (await AsyncStorage.getItem("doit_calendar_events")) ?? "[]",
      );
      for (const event of events) {
        const day = normalizeDay(`${event.year}-${event.month}-${event.day}`);
        if (day >= MIN_DAY)
          await saveEvent(DEVICE_SCOPE, {
            id: event.id,
            day,
            name: event.name,
            color: event.color,
            updatedAt: "",
            synced: false,
          });
      }
      await driver.commit([record(DEVICE_SCOPE, "meta", "legacy-v1", true)]);
    })().catch((error) => {
      migration = undefined;
      throw error;
    }))
  );
}

export async function importOnboardingEvents(scope: string): Promise<void> {
  const events = JSON.parse(
    (await AsyncStorage.getItem("doit_calendar_events")) ?? "[]",
  );
  const existing = new Set((await listEvents(scope)).map((event) => event.id));
  for (const event of events) {
    const day = normalizeDay(event.year + "-" + event.month + "-" + event.day);
    if (day >= MIN_DAY && !existing.has(event.id))
      await saveEvent(scope, {
        id: event.id,
        day,
        name: event.name,
        color: event.color,
        updatedAt: "",
        synced: false,
      });
  }
}

export async function monthRecords(
  scope: string,
  month: string,
): Promise<{ logs: Journal[]; events: JournalEvent[] }> {
  const date = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 1);
  const end =
    String(date.getFullYear()) +
    "-" +
    String(date.getMonth() + 1).padStart(2, "0") +
    "-01";
  const [logs, events] = await Promise.all([
    driver.listRange<Journal>(scope, "journal", month + "-01", end),
    driver.listRange<JournalEvent>(scope, "event", month + "-01", end),
  ]);
  return { logs, events };
}
