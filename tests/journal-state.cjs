const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const { randomUUID } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const sqlite = new DatabaseSync(":memory:");
const database = {
  execAsync: async (sql) => sqlite.exec(sql),
  getFirstAsync: async (sql, ...params) =>
    sqlite.prepare(sql).get(...params) ?? null,
  getAllAsync: async (sql, ...params) => sqlite.prepare(sql).all(...params),
  runAsync: async (sql, ...params) => sqlite.prepare(sql).run(...params),
  withExclusiveTransactionAsync: async (fn) => {
    sqlite.exec("begin");
    try {
      await fn(database);
      sqlite.exec("commit");
    } catch (error) {
      sqlite.exec("rollback");
      throw error;
    }
  },
};
const values = new Map(),
  files = new Map();
let failWrites = false;
const storage = {
  getItem: async (key) => values.get(key) ?? null,
  getAllKeys: async () => [...values.keys()],
  multiGet: async (keys) => keys.map((key) => [key, values.get(key) ?? null]),
  setItem: async (key, value) => values.set(key, value),
  multiSet: async (pairs) =>
    pairs.forEach(([key, value]) => values.set(key, value)),
};
const media = {
  storePhoto: async (uri, photo) => {
    if (uri === "missing") throw Error("missing file");
    files.set(photo.fileName, new Uint8Array([1, 2, 3]).buffer);
  },
  photoUri: async (photo) =>
    files.has(photo.fileName) ? "file:///" + photo.fileName : null,
  photoBytes: async (photo) => {
    if (!files.has(photo.fileName)) throw Error("missing photo");
    return files.get(photo.fileName);
  },
  writePhoto: async (photo, bytes) => files.set(photo.fileName, bytes),
};
let authId = "test-account";
const cloudTables = new Map(),
  cloudFiles = new Map();
let failCloud = false;
const supabase = {
  auth: {
    getUser: async () => ({ data: { user: { id: authId } }, error: null }),
    getSession: async () => ({
      data: { session: { user: { id: authId } } },
      error: null,
    }),
  },
  storage: {
    from: () => ({
      list: async (folder) => ({
        data: [...cloudFiles.keys()]
          .filter((key) => key.startsWith(folder + "/"))
          .map((key) => ({ name: key.split("/")[1] })),
        error: null,
      }),
      upload: async (key, bytes) => {
        if (failCloud) return { error: Error("offline") };
        cloudFiles.set(key, bytes);
        return { error: null };
      },
    }),
  },
  from: (table) => {
    const rows = cloudTables.get(table) ?? [];
    const builder = {
      select: () => builder,
      order: () => builder,
      range: async () => ({
        data: table.endsWith("_latest") ? rows : [],
        error: null,
      }),
      limit: async () => ({ data: rows.slice(-1), error: null }),
      insert: async (row) => {
        if (failCloud) return { error: Error("offline") };
        rows.push(row);
        cloudTables.set(table, rows);
        return { error: null };
      },
      upsert: async (row) => {
        if (failCloud) return { error: Error("offline") };
        if (!rows.some((existing) => existing.id === row.id)) rows.push(row);
        cloudTables.set(table, rows);
        return { error: null };
      },
    };
    return builder;
  },
};
const cache = new Map();
let timerId = 0;
function load(file) {
  const resolved = path.resolve(file);
  if (cache.has(resolved)) return cache.get(resolved);
  const exports = {};
  cache.set(resolved, exports);
  const source = ts.transpileModule(fs.readFileSync(resolved, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInNewContext(source, {
    exports,
    Date,
    URL,
    Promise,
    Map,
    Set,
    setTimeout: () => ++timerId,
    clearTimeout: () => {},
    fetch: global.fetch,
    require: (id) => {
      if (id === "expo-sqlite")
        return { openDatabaseAsync: async () => database };
      if (id === "expo-crypto") return { randomUUID };
      if (id === "react-native") return { Platform: { OS: "android" } };
      if (id.includes("async-storage"))
        return { __esModule: true, default: storage };
      if (id === "./media" || id === "../journal/media") return media;
      if (id === "./client") return { supabase };
      return load(path.resolve(path.dirname(resolved), id + ".ts"));
    },
  });
  return exports;
}
(async () => {
  const dates = load("src/journal/dates.ts");
  assert.equal(dates.normalizeDay("2026-12-2"), "2026-12-02");
  assert.equal(dates.moveDay("2026-12-31", 1), "2027-01-01");
  assert.equal(dates.moveDay("2028-03-01", -1), "2028-02-29");
  assert.throws(() => dates.dayDate("2027-02-29"), /Invalid/);
  assert.equal(dates.monthDays("2026-12")[0], null);
  assert.equal(dates.dateLabel("2026-12-11"), "11th Dec");
  assert.equal(dates.dateLabel("2026-12-21"), "21st Dec");
  const { JournalDraft } = load("src/journal/draft.ts");
  const repo = load("src/journal/repository.ts");
  const driver = load("src/journal/driver.ts");
  const initial = repo.emptyJournal("2026-12-11");
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const persisted = [];
  const draft = new JournalDraft(initial, async (entry) => {
    persisted.push(entry.text);
    if (persisted.length === 1) await gate;
    return { ...entry, revision: randomUUID(), synced: false };
  });
  draft.change({ text: "first" });
  const flush = draft.flush();
  draft.change({ text: "newer writing" });
  release();
  await flush;
  assert.equal(persisted.join("|"), "first|newer writing");
  assert.equal(draft.getSnapshot().dirty, false);
  assert.equal(draft.getSnapshot().entry.text, "newer writing");
  const failing = new JournalDraft(initial, async (entry) => {
    if (failWrites) throw Error("disk full");
    return { ...entry, revision: randomUUID() };
  });
  failWrites = true;
  failing.change({ text: "must survive" });
  await assert.rejects(failing.flush(), /disk full/);
  assert.equal(failing.getSnapshot().dirty, true);
  assert.equal(failing.getSnapshot().entry.text, "must survive");
  failWrites = false;
  await failing.flush();
  assert.equal(failing.getSnapshot().dirty, false);
  values.set(
    "log-2026-12-2",
    JSON.stringify({
      dateKey: "2026-12-2",
      text: "old journal",
      media: ["photo-cache", "missing"],
    }),
  );
  values.set(
    "log-2026-11-30",
    JSON.stringify({ text: "pre-calendar journal", media: [] }),
  );
  values.set(
    "doit_calendar_events",
    JSON.stringify([
      {
        id: "old-event",
        day: 3,
        month: 12,
        year: 2026,
        name: "Exam",
        color: "pink",
      },
    ]),
  );
  await repo.migrateLegacy();
  const migrated = await repo.getJournal("device", "2026-12-02");
  assert.equal(migrated.text, "old journal");
  assert.equal(migrated.photos.length, 2);
  assert.equal(migrated.photos[1].missing, true);
  assert.equal(
    values.has("log-2026-11-30"),
    true,
    "source records must never be deleted",
  );
  const saved = await repo.saveJournal("device", { ...initial, text: "today" });
  const newer = await repo.saveJournal("device", { ...saved, text: "newer" });
  await repo.markRevisionSynced("device", saved.revision);
  assert.equal(
    (await repo.getJournal("device", initial.day)).synced,
    false,
    "older upload must not mark newer writing backed up",
  );
  assert.equal(
    (await repo.pendingRevisions("device")).some(
      (entry) => entry.revision === newer.revision,
    ),
    true,
  );
  await repo.claimDeviceData("first-owner");
  assert.equal(
    (await repo.getJournal("first-owner", initial.day)).text,
    "newer",
  );
  assert.equal((await repo.getJournal("other-owner", initial.day)).text, "");
  assert.equal(
    (await repo.monthRecords("first-owner", "2026-12")).events.length,
    1,
  );
  assert.equal(
    (await repo.monthRecords("first-owner", "2027-01")).logs.length,
    0,
  );
  await repo.applyRemoteJournal("first-owner", {
    ...newer,
    text: "stale cloud",
    revision: randomUUID(),
    synced: true,
  });
  assert.equal(
    (await repo.getJournal("first-owner", initial.day)).text,
    "newer",
    "restore must not overwrite pending local edits",
  );
  const { parseSignInLink } = load("src/cloud/authLink.ts");
  const project = "https://example.supabase.co";
  assert.equal(
    parseSignInLink(
      project + "/auth/v1/verify?token=abc&type=magiclink",
      project,
    ).token_hash,
    "abc",
  );
  assert.throws(
    () =>
      parseSignInLink(
        "https://evil.example/auth/v1/verify?token=abc&type=magiclink",
        project,
      ),
    /original sign-in/,
  );
  const sync = load("src/cloud/sync.ts");
  const photo = {
    id: randomUUID(),
    fileName: randomUUID() + ".jpg",
    mimeType: "image/jpeg",
  };
  files.set(photo.fileName, new Uint8Array([1, 2]).buffer);
  values.set("sb-secret-auth-token", "must not be uploaded");
  values.set("tasks-2026-12-11", "[]");
  const cloudEntry = await repo.saveJournal(authId, {
    ...initial,
    text: "cloud backup",
    photos: [photo],
  });
  await sync.synchronize(authId, true);
  assert.equal((await repo.getJournal(authId, initial.day)).synced, true);
  assert.equal(cloudFiles.size, 1);
  assert.equal(cloudTables.get("journal_versions").length, 1);
  assert.equal(
    cloudTables.get("app_state_versions")[0].payload["sb-secret-auth-token"],
    undefined,
  );
  await sync.synchronize(authId);
  assert.equal(
    cloudTables.get("journal_versions").length,
    1,
    "sync retry must not duplicate a revision",
  );
  await repo.saveJournal(authId, { ...cloudEntry, text: "offline writing" });
  failCloud = true;
  await assert.rejects(sync.synchronize(authId));
  assert.equal((await repo.getJournal(authId, initial.day)).synced, false);
  failCloud = false;
  await sync.synchronize(authId);
  assert.equal((await repo.getJournal(authId, initial.day)).synced, true);
  values.delete("duit_cloud_restored:" + authId);
  values.set("doit_user_name", "New setup name");
  cloudTables.set("app_state_versions", [
    { payload: { doit_user_name: "Recovered name" } },
  ]);
  await sync.synchronize(authId, true);
  assert.equal(
    values.get("doit_user_name"),
    "Recovered name",
    "reinstall must recover saved profile over fresh onboarding",
  );
  assert.equal(
    (await driver.list(authId, "state-before-restore")).some(
      (row) => row.doit_user_name === "New setup name",
    ),
    true,
    "retain pre-restore local values",
  );
  values.set("doit_user_name", "Offline edit");
  await sync.synchronize(authId, true);
  assert.equal(
    values.get("doit_user_name"),
    "Offline edit",
    "reopening app must preserve offline edits",
  );
  await assert.rejects(sync.synchronize("another-account"), /Account changed/);
  assert.equal(
    sqlite.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  console.log(
    "PASS: calendar bounds, leap years, concurrent autosave, failed-save recovery, legacy migration, SQLite isolation and integrity, revision outbox, immutable photo upload, cloud retries, secret exclusion, and auth-link validation",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
