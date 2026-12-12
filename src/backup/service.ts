import AsyncStorage from "@react-native-async-storage/async-storage";
import { getRandomValues } from "expo-crypto";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import * as driver from "../journal/driver";
import { serialized, notifyJournal } from "../journal/repository";
import { Photo, StoredRecord } from "../journal/types";
import { photoUri, storePhoto, writePhoto, photoBytes } from "../journal/media";
import { resolvePhoto } from "../cloud/sync";
import { randomUUID } from "../utils/id";
import { withStorageLock } from "../storage/maintenance";
import { flushJournalDrafts, clearJournalDrafts } from "../journal/useJournal";
import { describe, readArchive, writeArchive } from "./archive";
import * as io from "./io";
import { isDataKey } from "./keys";
import { finishPendingRestore } from "./recovery";
import { ArchiveFile, PreparedBackup, Snapshot } from "./types";
const random = (n: number) => getRandomValues(new Uint8Array(n));
const validPhoto = (p: unknown): p is Photo =>
  !!p &&
  typeof p === "object" &&
  "fileName" in p &&
  typeof p.fileName === "string" &&
  /^[a-zA-Z0-9][a-zA-Z0-9.-]{0,180}$/.test(p.fileName) &&
  !p.fileName.includes("..") &&
  "id" in p &&
  typeof p.id === "string" &&
  "mimeType" in p &&
  typeof p.mimeType === "string" &&
  p.mimeType.startsWith("image/");
function visitPhotos(value: unknown, visit: (photo: Photo) => Photo): unknown {
  if (Array.isArray(value))
    return value.map((item) => visitPhotos(item, visit));
  if (value && typeof value === "object") {
    if (validPhoto(value)) return visit(value);
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        visitPhotos(item, visit),
      ]),
    );
  }
  return value;
}
export function validateSnapshot(value: unknown, files: Set<string>): Snapshot {
  const state = value as Snapshot;
  if (
    !state ||
    !state.storage ||
    typeof state.storage !== "object" ||
    Array.isArray(state.storage) ||
    !Array.isArray(state.records) ||
    state.records.length > 1000000 ||
    !state.legacyPhotos ||
    typeof state.legacyPhotos !== "object" ||
    Array.isArray(state.legacyPhotos)
  )
    throw Error("Backup data is invalid.");
  for (const [key, val] of Object.entries(state.storage)) {
    if (!isDataKey(key) || typeof val !== "string")
      throw Error("Backup contains unsupported settings.");
    if (
      /^(tasks-|habit-progress-|log-)/.test(key) ||
      [
        "duit_user",
        "duit_habits",
        "duit_onboarding_v2",
        "duit_color_tags",
        "duit_year_theme",
        "duit_task_ledger",
        "duit_life_reviews",
        "doit_goals",
        "doit_calendar_events",
        "goal_progress",
      ].includes(key)
    )
      JSON.parse(val);
    if (
      (key.startsWith("tasks-") ||
        ["duit_habits", "doit_goals", "doit_calendar_events"].includes(key)) &&
      !Array.isArray(JSON.parse(val))
    )
      throw Error("Backup contains invalid list data.");
    if (key === "duit_task_ledger" || key === "duit_life_reviews") {
      const data = JSON.parse(val);
      if (
        data.version !== 1 ||
        !Array.isArray(key === "duit_task_ledger" ? data.entries : data.reviews)
      )
        throw Error("Backup contains unsupported profile or task history.");
    }
    if (key.startsWith("log-")) {
      const legacy = JSON.parse(val);
      if (
        !Array.isArray(legacy.media ?? []) ||
        (legacy.media ?? []).some(
          (uri: unknown) =>
            typeof uri !== "string" ||
            !Object.prototype.hasOwnProperty.call(state.legacyPhotos, uri),
        )
      )
        throw Error("Backup is missing a legacy photo.");
    }
  }
  const identifiers = new Set<string>();
  for (const row of state.records) {
    if (
      !row ||
      typeof row.scope !== "string" ||
      !/^[a-zA-Z0-9-]{1,100}$/.test(row.scope) ||
      ![
        "meta",
        "journal",
        "revision",
        "event",
        "event-revision",
        "state-before-restore",
      ].includes(row.kind) ||
      typeof row.id !== "string" ||
      row.id.length > 200 ||
      row.data === undefined
    )
      throw Error("Backup contains an invalid record.");
    const id = JSON.stringify([row.scope, row.kind, row.id]);
    if (identifiers.has(id)) throw Error("Backup contains duplicate records.");
    identifiers.add(id);
    if (row.kind === "journal" || row.kind === "revision") {
      const entry = row.data as { day: string; text: string; photos: Photo[] };
      if (
        !entry ||
        typeof entry.day !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(entry.day) ||
        typeof entry.text !== "string" ||
        !Array.isArray(entry.photos) ||
        entry.photos.some((photo) => !validPhoto(photo))
      )
        throw Error("Backup contains an invalid journal.");
    }
    if (row.kind === "event" || row.kind === "event-revision") {
      const event = row.data as {
        id: string;
        day: string;
        name: string;
        color: string;
      };
      if (
        !event ||
        typeof event.id !== "string" ||
        typeof event.day !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(event.day) ||
        typeof event.name !== "string" ||
        typeof event.color !== "string"
      )
        throw Error("Backup contains an invalid event.");
    }
    visitPhotos(row.data, (photo) => {
      if (!files.has(`photos/${photo.fileName}`))
        throw Error("Backup is missing a photo file.");
      return photo;
    });
  }
  for (const photo of Object.values(state.legacyPhotos))
    if (!validPhoto(photo) || !files.has(`photos/${photo.fileName}`))
      throw Error("Backup is missing a legacy photo file.");
  return state;
}
async function capture(
  primaryScope: string,
): Promise<{ state: Snapshot; photos: Map<string, ArchiveFile> }> {
  const keys = (await AsyncStorage.getAllKeys()).filter(isDataKey);
  const storage = Object.fromEntries(
    (await AsyncStorage.multiGet(keys)).filter(
      (pair): pair is [string, string] => pair[1] !== null,
    ),
  );
  const records = await driver.exportAll(),
    photos = new Map<string, ArchiveFile>(),
    legacyPhotos: Record<string, Photo> = {};
  const references = new Map<string, { photo: Photo; scope: string }>();
  for (const row of records)
    visitPhotos(row.data, (photo) => {
      references.set(photo.fileName, { photo, scope: row.scope });
      return photo;
    });
  for (const [key, raw] of Object.entries(storage))
    if (key.startsWith("log-")) {
      const legacy = JSON.parse(raw);
      for (const uri of legacy.media ?? []) {
        if (typeof uri !== "string")
          throw Error("A legacy journal has an invalid photo reference.");
        if (!legacyPhotos[uri]) {
          const id = randomUUID(),
            extension =
              uri
                .split(/[?#]/)[0]
                .match(/\.(png|webp|heic|heif|gif|avif)$/i)?.[1]
                ?.toLowerCase() ?? "jpg";
          const mimeType: Record<string, string> = {
            jpg: "image/jpeg",
            png: "image/png",
            webp: "image/webp",
            heic: "image/heic",
            heif: "image/heif",
            gif: "image/gif",
            avif: "image/avif",
          };
          const photo = {
            id,
            fileName: `${id}.${extension}`,
            mimeType: mimeType[extension],
          };
          try {
            await storePhoto(uri, photo);
          } catch {
            throw Error(
              "An older journal photo is missing. A complete backup cannot be created until it is recovered.",
            );
          }
          legacyPhotos[uri] = photo;
          references.set(photo.fileName, { photo, scope: primaryScope });
        }
      }
    }
  for (const [fileName, { photo, scope }] of references) {
    const uri = (await photoUri(photo)) ?? (await resolvePhoto(scope, photo));
    if (!uri)
      throw Error(
        "A photo is unavailable. Connect to its backup or recover the original before exporting all data.",
      );
    photos.set(`photos/${fileName}`, { uri, name: fileName, size: 0 });
  }
  return { state: { storage, records, legacyPhotos }, photos };
}
async function create(
  primaryScope: string,
  password: string,
  progress: (message: string) => void,
  persistent = false,
): Promise<ArchiveFile> {
  progress("Collecting records and photos…");
  const { state, photos } = await capture(primaryScope),
    stateFile = await io.makeFile("state.json");
  const stateWriter = await io.openWriter(stateFile);
  try {
    await stateWriter.write(utf8ToBytes(JSON.stringify(state)));
  } finally {
    await stateWriter.close();
  }
  const sources = [stateFile, ...photos.values()];
  let output: ArchiveFile | undefined;
  try {
    const descriptions = [];
    let index = 0;
    for (const [name, file] of [
      ["state.json", stateFile],
      ...photos.entries(),
    ] as [string, ArchiveFile][]) {
      progress(`Checking source ${++index} of ${sources.length}`);
      descriptions.push(await describe(name, file));
    }
    const manifest = {
      format: "duit-backup" as const,
      version: 1 as const,
      createdAt: new Date().toISOString(),
      primaryScope,
      files: descriptions,
    };
    validateSnapshot(state, new Set(descriptions.map((file) => file.name)));
    output = await io.makeFile(
      `Duit-${new Date().toISOString().replace(/[:.]/g, "-")}.duitbackup`,
      persistent,
    );
    progress("Protecting backup with your password…");
    await writeArchive(output, manifest, sources, password, random, progress);
    return output;
  } catch (error) {
    if (output) await io.removeFile(output).catch(() => {});
    throw error;
  } finally {
    await io.removeFile(stateFile).catch(() => {});
  }
}
export async function createBackup(
  scope: string,
  password: string,
  progress: (message: string) => void,
): Promise<ArchiveFile> {
  if (password.length < 10)
    throw Error("Use a backup password with at least 10 characters.");
  await flushJournalDrafts();
  return withStorageLock(() =>
    serialized(() => create(scope, password, progress)),
  );
}
export async function inspectBackup(
  file: ArchiveFile,
  password: string,
  progress: (message: string) => void,
): Promise<PreparedBackup> {
  const checked = await readArchive(file, password, progress);
  try {
    const stateBytes = await io.readBytes(checked.files.get("state.json")!);
    const snapshot = validateSnapshot(
      JSON.parse(new TextDecoder().decode(stateBytes)),
      new Set(checked.files.keys()),
    );
    return { ...checked, snapshot };
  } catch (error) {
    await discardPrepared(checked);
    throw error;
  }
}
export async function discardPrepared(backup: {
  files: Map<string, ArchiveFile>;
}): Promise<void> {
  for (const file of backup.files.values())
    await io.removeFile(file).catch(() => {});
}
export async function restoreBackup(
  backup: PreparedBackup,
  currentScope: string,
  accountEmail: string | null,
  password: string,
  progress: (message: string) => void,
): Promise<void> {
  if (accountEmail && backup.manifest.primaryScope !== currentScope)
    throw Error(
      "This backup belongs to a different local account. Restore it in a signed-out installation to keep accounts separate.",
    );
  await flushJournalDrafts();
  await withStorageLock(() =>
    serialized(async () => {
      const safety = await create(currentScope, password, progress, true);
      await AsyncStorage.setItem("duit_backup_safety", JSON.stringify(safety));
      const photoMap = new Map<string, Photo>();
      const mapPhoto = (photo: Photo): Photo => {
        if (!photoMap.has(photo.fileName))
          photoMap.set(photo.fileName, {
            id: photo.id,
            fileName: `${randomUUID()}.${photo.fileName.split(".").pop()}`,
            mimeType: photo.mimeType,
          });
        return photoMap.get(photo.fileName)!;
      };
      const records = backup.snapshot.records.map((row) => ({
        ...row,
        data: visitPhotos(row.data, mapPhoto),
      }));
      const storage = { ...backup.snapshot.storage };
      for (const photo of Object.values(backup.snapshot.legacyPhotos))
        mapPhoto(photo);
      let restoredPhotos = 0;
      for (const [name, photo] of photoMap) {
        progress(`Restoring photo ${++restoredPhotos} of ${photoMap.size}`);
        const source = backup.files.get(`photos/${name}`);
        if (!source)
          throw Error("A photo is missing from the validated backup.");
        const bytes = await io.readBytes(source);
        const expected = backup.manifest.files.find(
          (file) => file.name === `photos/${name}`,
        );
        if (
          !expected ||
          bytes.length !== expected.size ||
          bytesToHex(sha256(bytes)) !== expected.sha256
        )
          throw Error(
            "A staged photo changed after validation. Check the backup again.",
          );
        await writePhoto(photo, bytes.buffer as ArrayBuffer);
        if (
          bytesToHex(sha256(new Uint8Array(await photoBytes(photo)))) !==
          bytesToHex(sha256(bytes))
        )
          throw Error("Restored photo could not be verified.");
      }
      for (const [key, raw] of Object.entries(storage))
        if (key.startsWith("log-")) {
          const legacy = JSON.parse(raw);
          legacy.media = await Promise.all(
            (legacy.media ?? []).map((uri: string) =>
              photoUri(mapPhoto(backup.snapshot.legacyPhotos[uri])),
            ),
          );
          storage[key] = JSON.stringify(legacy);
        }
      const deviceId = randomUUID(),
        now = new Date().toISOString(),
        additions: StoredRecord[] = [];
      for (const row of records) {
        if (
          row.scope === backup.manifest.primaryScope &&
          (row.kind === "journal" || row.kind === "event")
        ) {
          const data = row.data as Record<string, unknown>,
            revision = randomUUID();
          row.data = { ...data, revision, updatedAt: now, synced: false };
          additions.push({
            scope: row.scope,
            kind: row.kind === "journal" ? "revision" : "event-revision",
            id: revision,
            data: { ...(row.data as object), deviceId },
          });
        }
      }
      // Never reuse the source device identity, but retain its original revision history.
      const deviceRecord = records.find(
        (row) =>
          row.scope === "device" &&
          row.kind === "meta" &&
          row.id === "device-id",
      );
      if (deviceRecord) deviceRecord.data = deviceId;
      else
        additions.push({
          scope: "device",
          kind: "meta",
          id: "device-id",
          data: deviceId,
        });
      progress("Committing restored records…");
      await driver.prepareRestore({
        storage,
        records: [...records, ...additions],
        primaryScope: backup.manifest.primaryScope,
      });
      await finishPendingRestore();
      clearJournalDrafts();
      notifyJournal();
    }),
  );
}
export async function saveBackupToPhone(
  file: ArchiveFile,
): Promise<ArchiveFile> {
  const original = await describe(file.name, file),
    saved = await io.saveToPhone(file),
    copied = await describe(saved.name, saved);
  if (original.size !== copied.size || original.sha256 !== copied.sha256)
    throw Error("Saved backup could not be verified. Please save it again.");
  await AsyncStorage.setItem(
    "duit_backup_last_saved",
    new Date().toISOString(),
  );
  return saved;
}
