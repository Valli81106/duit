const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  ts = require("typescript");
const crypto = require("node:crypto"),
  { DatabaseSync } = require("node:sqlite");
const sqlite = new DatabaseSync(":memory:");
let failRestoreSQL = false,
  failRestoreStorage = false;
const database = {
  execAsync: async (sql) => sqlite.exec(sql),
  getFirstAsync: async (sql, ...args) =>
    sqlite.prepare(sql).get(...args) ?? null,
  getAllAsync: async (sql, ...args) => sqlite.prepare(sql).all(...args),
  runAsync: async (sql, ...args) => {
    if (failRestoreSQL && sql.startsWith("INSERT INTO documents")) {
      failRestoreSQL = false;
      throw Error("disk full");
    }
    return sqlite.prepare(sql).run(...args);
  },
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
let nextFile = 0;
const storage = {
  getItem: async (key) => values.get(key) ?? null,
  getAllKeys: async () => [...values.keys()],
  multiGet: async (keys) => keys.map((key) => [key, values.get(key) ?? null]),
  setItem: async (k, v) => values.set(k, v),
  removeItem: async (k) => values.delete(k),
  multiRemove: async (keys) => keys.forEach((k) => values.delete(k)),
  multiSet: async (pairs) => {
    for (const [k, v] of pairs) {
      values.set(k, v);
      if (failRestoreStorage) {
        failRestoreStorage = false;
        throw Error("interrupted preferences write");
      }
    }
  },
};
const io = {
  makeFile: async (name, persistent = false) => ({
    uri: `${persistent ? "safety" : "temp"}:${++nextFile}`,
    name,
    size: 0,
  }),
  openReader: async (file) => {
    const bytes = files.get(file.uri);
    if (!bytes) throw Error("missing source");
    let offset = 0;
    return {
      read: async (n) => {
        const part = bytes.slice(offset, offset + n);
        offset += part.length;
        return part;
      },
      close: () => {},
    };
  },
  openWriter: async (file) => {
    const parts = [];
    return {
      write: async (bytes) => parts.push(Buffer.from(bytes)),
      close: async () => {
        const bytes = new Uint8Array(Buffer.concat(parts));
        files.set(file.uri, bytes);
        file.size = bytes.length;
      },
    };
  },
  removeFile: async (file) => files.delete(file.uri),
  readBytes: async (file) => files.get(file.uri),
  saveToPhone: async (source) => {
    const file = { ...source, uri: "external:" + source.uri };
    files.set(file.uri, files.get(source.uri).slice());
    return file;
  },
};
const media = {
  photoUri: async (photo) =>
    files.has("photo:" + photo.fileName) ? "photo:" + photo.fileName : null,
  photoBytes: async (photo) => {
    const bytes = files.get("photo:" + photo.fileName);
    if (!bytes) throw Error("missing photo");
    return bytes.slice().buffer;
  },
  writePhoto: async (photo, bytes) =>
    files.set("photo:" + photo.fileName, new Uint8Array(bytes).slice()),
  storePhoto: async (uri, photo) => {
    if (!files.has(uri)) throw Error("missing legacy photo");
    files.set("photo:" + photo.fileName, files.get(uri).slice());
  },
};
const cache = new Map();
function load(file) {
  const resolved = path.resolve(file);
  if (cache.has(resolved)) return cache.get(resolved);
  const exports = {};
  cache.set(resolved, exports);
  const source = ts.transpileModule(fs.readFileSync(resolved, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInNewContext(source, {
    exports,
    Uint8Array,
    ArrayBuffer,
    DataView,
    TextEncoder,
    TextDecoder,
    URL,
    Date,
    Promise,
    Map,
    Set,
    setTimeout,
    clearTimeout,
    require: (id) => {
      if (id.startsWith("@noble/")) return require(id);
      if (id === "expo-crypto")
        return {
          getRandomValues: (bytes) => crypto.webcrypto.getRandomValues(bytes),
          randomUUID: crypto.randomUUID,
        };
      if (id === "react-native") return { Platform: { OS: "android" } };
      if (id === "expo-sqlite")
        return { openDatabaseAsync: async () => database };
      if (id.includes("async-storage"))
        return { __esModule: true, default: storage };
      if (id === "./io") return io;
      if (id.includes("journal/media") || id === "./media") return media;
      if (id.includes("journal/useJournal"))
        return {
          flushJournalDrafts: async () => {},
          clearJournalDrafts: () => {},
        };
      if (id.includes("cloud/sync"))
        return { resolvePhoto: async (scope, photo) => media.photoUri(photo) };
      return load(path.resolve(path.dirname(resolved), id + ".ts"));
    },
  });
  return exports;
}
(async () => {
  const driver = load("src/journal/driver.ts"),
    repo = load("src/journal/repository.ts"),
    service = load("src/backup/service.ts"),
    archive = load("src/backup/archive.ts"),
    recovery = load("src/backup/recovery.ts");
  const password = "test password 1234",
    photo = {
      id: "photo-id",
      fileName: "photo-original.jpg",
      mimeType: "image/jpeg",
    },
    deletedPhoto = {
      id: "old-photo",
      fileName: "photo-history.png",
      mimeType: "image/png",
    };
  const photoData = crypto.randomBytes(700000),
    historyData = new Uint8Array([9, 8, 7, 6]);
  files.set("photo:" + photo.fileName, new Uint8Array(photoData));
  files.set("photo:" + deletedPhoto.fileName, historyData);
  files.set("old-file://november", new Uint8Array([4, 3, 2, 1]));
  values.set("doit_user_name", "Valli 🦋");
  values.set("duit_user", JSON.stringify({ name: "Valli", onboarded: true }));
  values.set(
    "duit_habits",
    JSON.stringify([{ id: "habit-1", name: "Read", days: [0, 1] }]),
  );
  values.set(
    "habit-progress-2026-12-11",
    JSON.stringify({ done: ["habit-1"], scheduled: [] }),
  );
  values.set(
    "tasks-2026-12-11",
    JSON.stringify([
      {
        id: "task-1",
        text: "My task",
        subtasks: [{ id: "sub-1", text: "Subtask" }],
      },
    ]),
  );
  values.set("doit_goals", '["Build Duit"]');
  values.set("duit_year_theme", '{"theme":"Focus","year":2027}');
  const ledgerData = JSON.stringify({
    version: 1,
    entries: [
      {
        task: {
          id: "carried",
          label: "Build",
          done: false,
          dateKey: "2026-12-10",
          subTasks: [],
        },
        createdOn: "2026-12-10",
        completedOn: null,
        deleted: false,
      },
    ],
  });
  const wheelData = JSON.stringify({
    version: 1,
    reviews: [
      {
        id: "review-1",
        reviewedOn: "2026-12-11T12:00:00Z",
        sections: [
          { id: "health", name: "Health", color: "#FD85DF", score: 7 },
          { id: "work", name: "Work", color: "#0892FF", score: 4 },
        ],
      },
    ],
  });
  values.set("duit_task_ledger", ledgerData);
  values.set("duit_life_reviews", wheelData);
  values.set("duit_color_tags", '{"pink":"personal"}');
  values.set(
    "log-2026-11-01",
    JSON.stringify({
      text: "Old November log",
      media: ["old-file://november"],
    }),
  );
  values.set("sb-project-auth-token", "SECRET NEVER EXPORT");
  values.set("duit_password", "SECRET NEVER EXPORT");
  values.set("duit_cloud_account", "some-account");
  await repo.saveJournal("device", {
    ...repo.emptyJournal("2026-12-11"),
    text: "Earlier journal",
    photos: [photo, deletedPhoto],
  });
  await repo.saveJournal("device", {
    ...repo.emptyJournal("2026-12-11"),
    text: "Latest journal 🦋",
    photos: [photo],
  });
  await repo.saveEvent("device", {
    id: "event-1",
    day: "2026-12-12",
    name: "Exam",
    color: "#000DFF",
    updatedAt: "",
    synced: false,
  });
  const progress = [];
  const backup = await service.createBackup("device", password, (text) =>
    progress.push(text),
  );
  assert.ok(backup.size > photoData.length);
  const encrypted = files.get(backup.uri);
  assert.equal(
    Buffer.from(encrypted).includes(Buffer.from("Latest journal")),
    false,
    "journal must be encrypted",
  );
  // Verify the first frame with Node's independent crypto implementation.
  const header = encrypted.slice(0, 32),
    length = new DataView(
      encrypted.buffer,
      encrypted.byteOffset + 32,
      4,
    ).getUint32(0),
    ciphertext = encrypted.slice(36, 36 + length),
    sequence = Buffer.alloc(4),
    key = crypto.pbkdf2Sync(
      password,
      header.slice(8, 24),
      600000,
      32,
      "sha256",
    ),
    nonce = Buffer.concat([header.slice(24), sequence]);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(Buffer.concat([header, sequence]));
  decipher.setAuthTag(ciphertext.slice(-16));
  const manifest = JSON.parse(
    Buffer.concat([decipher.update(ciphertext.slice(0, -16)), decipher.final()])
      .subarray(1)
      .toString(),
  );
  assert.equal(manifest.format, "duit-backup");
  const checked = await service.inspectBackup(backup, password, () => {});
  assert.equal(checked.snapshot.storage.doit_user_name, "Valli 🦋");
  assert.equal(checked.snapshot.storage.duit_task_ledger, ledgerData);
  assert.equal(checked.snapshot.storage.duit_life_reviews, wheelData);
  assert.equal(checked.snapshot.storage["sb-project-auth-token"], undefined);
  assert.equal(checked.snapshot.storage.duit_password, undefined);
  assert.equal(checked.snapshot.storage.duit_cloud_account, undefined);
  assert.equal(
    checked.manifest.files.length,
    4,
    "current, historical and legacy photos must all be included",
  );
  await assert.rejects(
    service.inspectBackup(backup, "wrong password", () => {}),
    /incorrect|damaged/,
  );
  const beforeTamper = JSON.stringify(await driver.exportAll());
  const damaged = { ...backup, uri: "tampered" };
  files.set(damaged.uri, encrypted.slice());
  files.get(damaged.uri)[100] ^= 1;
  await assert.rejects(
    service.inspectBackup(damaged, password, () => {}),
    /incorrect|damaged/,
  );
  assert.equal(JSON.stringify(await driver.exportAll()), beforeTamper);
  const truncated = { ...backup, uri: "truncated" };
  files.set(truncated.uri, encrypted.slice(0, -7));
  await assert.rejects(
    service.inspectBackup(truncated, password, () => {}),
    /truncated/,
  );
  assert.throws(
    () =>
      archive.validateManifest({
        ...manifest,
        files: [
          manifest.files[0],
          { name: "photos/../../bad", size: 1, sha256: "a".repeat(64) },
        ],
      }),
    /unsafe/,
  );
  assert.throws(
    () =>
      service.validateSnapshot(
        { ...checked.snapshot, storage: { "sb-auth-token": "bad" } },
        new Set(checked.files.keys()),
      ),
    /unsupported/,
  );
  const missing = {
    ...checked.snapshot,
    records: checked.snapshot.records.map((row) =>
      row.kind === "journal"
        ? {
            ...row,
            data: {
              ...row.data,
              photos: [{ ...photo, fileName: "missing.jpg" }],
            },
          }
        : row,
    ),
  };
  assert.throws(
    () => service.validateSnapshot(missing, new Set(checked.files.keys())),
    /missing a photo/,
  );
  values.set("doit_user_name", "Changed after export");
  values.set("duit_task_ledger", JSON.stringify({ version: 1, entries: [] }));
  values.set("duit_life_reviews", JSON.stringify({ version: 1, reviews: [] }));
  values.set("tasks-2026-12-12", '[{"id":"new-task"}]');
  await repo.saveJournal("device", {
    ...repo.emptyJournal("2026-12-12"),
    text: "New unsaved-in-backup day",
    photos: [],
  });
  await service.restoreBackup(checked, "device", null, password, () => {});
  assert.equal(values.get("doit_user_name"), "Valli 🦋");
  assert.equal(values.get("duit_task_ledger"), ledgerData);
  assert.equal(values.get("duit_life_reviews"), wheelData);
  assert.equal(values.has("tasks-2026-12-12"), false);
  assert.equal(values.get("sb-project-auth-token"), "SECRET NEVER EXPORT");
  assert.equal(values.has("duit_cloud_account"), false);
  const restored = await repo.getJournal("device", "2026-12-11");
  assert.equal(restored.text, "Latest journal 🦋");
  assert.notEqual(
    restored.photos[0].fileName,
    photo.fileName,
    "never overwrite an existing photo file",
  );
  assert.deepEqual(
    Buffer.from(await media.photoBytes(restored.photos[0])),
    photoData,
  );
  assert.equal((await repo.getJournal("device", "2026-12-12")).text, "");
  assert.ok(
    (await repo.pendingRevisions("device")).some(
      (row) => row.revision === restored.revision,
    ),
    "restored current state needs a fresh revision",
  );
  const legacy = JSON.parse(values.get("log-2026-11-01"));
  assert.notEqual(legacy.media[0], "old-file://november");
  assert.deepEqual([...files.get(legacy.media[0])], [4, 3, 2, 1]);
  assert.equal(
    (await driver.exportAll()).some(
      (row) =>
        row.kind === "revision" &&
        row.data.photos?.some((photo) => photo.id === "old-photo"),
    ),
    true,
    "retain old revisions and removed photos",
  );
  // The automatic before-restore copy must restore the overwritten device state.
  const safety = JSON.parse(values.get("duit_backup_safety")),
    undo = await service.inspectBackup(safety, password, () => {});
  await service.restoreBackup(undo, "device", null, password, () => {});
  assert.equal(values.get("doit_user_name"), "Changed after export");
  assert.equal(
    (await repo.getJournal("device", "2026-12-12")).text,
    "New unsaved-in-backup day",
  );
  // Simulate interruption between preferences and SQLite. Startup replay must finish it.
  failRestoreStorage = true;
  await assert.rejects(
    service.restoreBackup(checked, "device", null, password, () => {}),
    /interrupted/,
  );
  assert.ok(await driver.restoreJob());
  assert.equal(
    (await repo.getJournal("device", "2026-12-12")).text,
    "New unsaved-in-backup day",
  );
  await recovery.finishPendingRestore();
  assert.equal(await driver.restoreJob(), null);
  assert.equal(values.get("doit_user_name"), "Valli 🦋");
  assert.equal((await repo.getJournal("device", "2026-12-12")).text, "");
  // SQLite must roll back the entire document replacement, retaining the redo plan.
  await repo.saveJournal("device", {
    ...repo.emptyJournal("2026-12-12"),
    text: "Keep until transaction succeeds",
    photos: [],
  });
  failRestoreSQL = true;
  await assert.rejects(
    service.restoreBackup(checked, "device", null, password, () => {}),
    /disk full/,
  );
  assert.equal(
    (await repo.getJournal("device", "2026-12-12")).text,
    "Keep until transaction succeeds",
  );
  assert.ok(await driver.restoreJob());
  await recovery.finishPendingRestore();
  assert.equal((await repo.getJournal("device", "2026-12-12")).text, "");
  await assert.rejects(
    service.restoreBackup(
      checked,
      "different-account",
      "me@example.com",
      password,
      () => {},
    ),
    /different local account/,
  );
  const saved = await service.saveBackupToPhone(backup);
  assert.equal(files.get(saved.uri).length, encrypted.length);
  assert.ok(values.get("duit_backup_last_saved"));
  assert.equal(
    sqlite.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  await service.discardPrepared(checked);
  await service.discardPrepared(undo);
  if (process.env.DUIT_BACKUP_UI_FIXTURE) {
    const entry = await repo.getJournal("device", "2026-12-11");
    files.set(
      "photo:" + entry.photos[0].fileName,
      new Uint8Array(fs.readFileSync("assets/branding/icon.png")),
    );
    values.set("doit_user_name", "Backup preview");
    const fixture = await service.createBackup("device", password, () => {});
    fs.writeFileSync(
      process.env.DUIT_BACKUP_UI_FIXTURE,
      files.get(fixture.uri),
    );
  }
  console.log(
    "PASS: encrypted streaming backup, independent AES-GCM verification, all settings/tasks/habits/events, Unicode journals, current/historical/legacy photo bytes, password and corruption rejection, path validation, credential exclusion, full restore, recovery copy, interrupted preferences and transactional SQLite recovery, account isolation, and verified external save",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
