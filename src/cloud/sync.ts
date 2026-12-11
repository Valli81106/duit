import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "../utils/id";
import { supabase } from "./client";
import { Photo, Journal, JournalEvent } from "../journal/types";
import { photoBytes, photoUri, writePhoto, storePhoto } from "../journal/media";
import * as repository from "../journal/repository";
import * as driver from "../journal/driver";
const BUCKET = "journal-photos";
const allowedKey = (key: string) =>
  key.startsWith("tasks-") ||
  key.startsWith("habit-progress-") ||
  [
    "duit_user",
    "doit_user_name",
    "doit_calendar_events",
    "doit_goals",
    "duit_habits",
    "duit_year_theme",
    "duit_color_tags",
    "goal_progress",
    "duit_onboarding_v2",
  ].includes(key);
export async function bindAccount(uid: string): Promise<void> {
  const bound = await AsyncStorage.getItem("duit_cloud_account");
  if (bound && bound !== uid)
    throw Error(
      "This device is linked to another account. Sign in with the original email to keep data separate.",
    );
  await AsyncStorage.setItem("duit_cloud_account", uid);
  await repository.claimDeviceData(uid);
}
async function uploadPhoto(scope: string, photo: Photo): Promise<Photo> {
  if (!supabase) throw Error("Cloud not configured");
  const path = `${scope}/${photo.fileName}`;
  const { data, error: existingError } = await supabase.storage
    .from(BUCKET)
    .list(scope, { search: photo.fileName, limit: 100 });
  if (existingError) throw existingError;
  if (!data?.some((item) => item.name === photo.fileName)) {
    const bytes = await photoBytes(photo);
    if (bytes.byteLength > 25 * 1024 * 1024)
      throw Error(
        "A photo exceeds the 25 MB cloud limit. Its local copy is safe.",
      );
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, bytes, { contentType: photo.mimeType, upsert: false });
    if (error && String(error.statusCode) !== "409") throw error;
  }
  return {
    id: photo.id,
    fileName: photo.fileName,
    mimeType: photo.mimeType,
    remotePath: path,
  };
}
export async function resolvePhoto(
  scope: string,
  photo: Photo,
): Promise<string | null> {
  const local = await photoUri(photo);
  if (local) return local;
  if (photo.legacySource) {
    try {
      await storePhoto(photo.legacySource, photo);
      return photoUri(photo);
    } catch {
      /* Try the private cloud copy next. */
    }
  }
  if (!supabase || scope === "device") return null;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(photo.remotePath ?? `${scope}/${photo.fileName}`, 60);
  if (error) throw error;
  const response = await fetch(data.signedUrl);
  if (!response.ok) throw Error("Photo restore failed");
  await writePhoto(photo, await response.arrayBuffer());
  return photoUri(photo);
}
async function pageRemote<T>(
  table: string,
  order: string,
  consume: (payload: T) => Promise<void>,
) {
  if (!supabase) return;
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await supabase
      .from(table)
      .select("payload")
      .order(order)
      .range(offset, offset + 99);
    if (error) throw error;
    for (const row of data ?? []) await consume(row.payload as T);
    if (!data || data.length < 100) break;
  }
}
async function syncState(restore: boolean) {
  if (!supabase) return;
  const { data: session } = await supabase.auth.getSession();
  const owner = session.session?.user.id;
  if (!owner) throw Error("Sign in to back up");
  const { data, error } = await supabase
    .from("app_state_versions")
    .select("payload")
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const remote = (data?.[0]?.payload ?? {}) as Record<string, string>;
  const restoreMarker = `duit_cloud_restored:${owner}`;
  if (restore && !(await AsyncStorage.getItem(restoreMarker))) {
    // A fresh installation may already have new onboarding answers. Restore
    // the account's saved answers once, retaining the device's prior values.
    const localKeys = (await AsyncStorage.getAllKeys()).filter(allowedKey);
    await driver.commit([
      {
        scope: owner,
        kind: "state-before-restore",
        id: randomUUID(),
        data: Object.fromEntries(await AsyncStorage.multiGet(localKeys)),
      },
    ]);
    const additions: [string, string][] = [];
    for (const [key, value] of Object.entries(remote))
      if (allowedKey(key) && typeof value === "string")
        additions.push([key, value]);
    if (additions.length) await AsyncStorage.multiSet(additions);
    await AsyncStorage.setItem(restoreMarker, "true");
  }
  const keys = (await AsyncStorage.getAllKeys()).filter(allowedKey).sort();
  const current = Object.fromEntries(
    (await AsyncStorage.multiGet(keys)).filter(
      (pair): pair is [string, string] => pair[1] !== null,
    ),
  );
  const stable = (value: Record<string, string>) =>
    JSON.stringify(
      Object.fromEntries(
        Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
      ),
    );
  if (stable(current) !== stable(remote)) {
    const { error: writeError } = await supabase
      .from("app_state_versions")
      .insert({ owner_id: owner, id: randomUUID(), payload: current });
    if (writeError) throw writeError;
  }
}
export async function synchronize(
  scope: string,
  restoreState = false,
): Promise<void> {
  if (!supabase) throw Error("Cloud is not connected yet");
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (auth.user?.id !== scope)
    throw Error("Account changed. Reopen backup settings.");
  await pageRemote<Journal>("journal_latest", "day", (entry) =>
    repository.applyRemoteJournal(scope, entry),
  );
  await pageRemote<JournalEvent>("event_latest", "event_id", (event) =>
    repository.applyRemoteEvent(scope, event),
  );
  let failed: unknown;
  for (const revision of await repository.pendingRevisions(scope)) {
    try {
      const photos: Photo[] = [];
      for (const photo of revision.photos)
        photos.push(await uploadPhoto(scope, photo));
      const payload = { ...revision, photos, synced: true };
      const { error } = await supabase.from("journal_versions").upsert(
        {
          owner_id: scope,
          id: revision.revision,
          day: revision.day,
          payload,
        },
        { onConflict: "owner_id,id", ignoreDuplicates: true },
      );
      if (error) throw error;
      await repository.markRevisionSynced(scope, revision.revision);
    } catch (error) {
      failed = error;
    }
  }
  const eventRevisions = await driver.list<JournalEvent & { revision: string }>(
    scope,
    "event-revision",
  );
  for (const event of eventRevisions.filter((event) => !event.synced)) {
    try {
      const { error } = await supabase.from("event_versions").upsert(
        {
          owner_id: scope,
          id: event.revision,
          event_id: event.id,
          payload: { ...event, synced: true },
        },
        { onConflict: "owner_id,id", ignoreDuplicates: true },
      );
      if (error) throw error;
      await driver.commit([
        {
          scope,
          kind: "event-revision",
          id: event.revision,
          data: { ...event, synced: true },
        },
      ]);
      await repository.markEventSynced(scope, event.id, event.updatedAt);
    } catch (error) {
      failed = error;
    }
  }
  await syncState(restoreState);
  if (failed) throw failed;
}
