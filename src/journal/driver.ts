import { openDatabaseAsync, SQLiteDatabase } from "expo-sqlite";
import { StoredRecord } from "./types";
let pending: Promise<SQLiteDatabase> | undefined;
function database() {
  if (!pending)
    pending = (async () => {
      const db = await openDatabaseAsync("duit-journal-v1.db");
      await db.execAsync(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS documents (scope TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(scope,kind,id));
      CREATE INDEX IF NOT EXISTS documents_by_kind ON documents(scope,kind);
      CREATE TABLE IF NOT EXISTS restore_job (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);`);
      const columns = await db.getAllAsync<{ name: string }>(
        "PRAGMA table_info(documents)",
      );
      if (!columns.some((column) => column.name === "day"))
        await db.execAsync("ALTER TABLE documents ADD COLUMN day TEXT");
      await db.execAsync(
        "UPDATE documents SET day=json_extract(data,'$.day') WHERE day IS NULL; CREATE INDEX IF NOT EXISTS documents_by_day ON documents(scope,kind,day); PRAGMA user_version=2;",
      );
      return db;
    })().catch((error) => {
      pending = undefined;
      throw error;
    });
  return pending;
}
export async function read<T>(
  scope: string,
  kind: string,
  id: string,
): Promise<T | null> {
  const row = await (
    await database()
  ).getFirstAsync<{ data: string }>(
    "SELECT data FROM documents WHERE scope=? AND kind=? AND id=?",
    scope,
    kind,
    id,
  );
  return row ? JSON.parse(row.data) : null;
}
export async function list<T>(scope: string, kind: string): Promise<T[]> {
  const rows = await (
    await database()
  ).getAllAsync<{ data: string }>(
    "SELECT data FROM documents WHERE scope=? AND kind=? ORDER BY id",
    scope,
    kind,
  );
  return rows.map((row) => JSON.parse(row.data));
}
export async function commit(records: StoredRecord[]): Promise<void> {
  const db = await database();
  await db.withExclusiveTransactionAsync(async (transaction) => {
    for (const row of records)
      await transaction.runAsync(
        "INSERT INTO documents(scope,kind,id,data,day) VALUES (?,?,?,?,?) ON CONFLICT(scope,kind,id) DO UPDATE SET data=excluded.data,day=excluded.day",
        row.scope,
        row.kind,
        row.id,
        JSON.stringify(row.data),
        typeof row.data === "object" && row.data && "day" in row.data
          ? String(row.data.day)
          : null,
      );
  });
}

export async function listRange<T>(
  scope: string,
  kind: string,
  start: string,
  end: string,
): Promise<T[]> {
  const rows = await (
    await database()
  ).getAllAsync<{ data: string }>(
    "SELECT data FROM documents WHERE scope=? AND kind=? AND day>=? AND day<? ORDER BY day",
    scope,
    kind,
    start,
    end,
  );
  return rows.map((row) => JSON.parse(row.data));
}

export async function exportAll(): Promise<StoredRecord[]> {
  const rows = await (
    await database()
  ).getAllAsync<{ scope: string; kind: string; id: string; data: string }>(
    "SELECT scope,kind,id,data FROM documents ORDER BY scope,kind,id",
  );
  return rows.map((row) => ({ ...row, data: JSON.parse(row.data) }));
}
export async function restoreJob<T>(): Promise<T | null> {
  const row = await (
    await database()
  ).getFirstAsync<{ data: string }>("SELECT data FROM restore_job WHERE id=1");
  return row ? JSON.parse(row.data) : null;
}
export async function prepareRestore(data: unknown): Promise<void> {
  await (
    await database()
  ).runAsync(
    "INSERT INTO restore_job(id,data) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
    JSON.stringify(data),
  );
}
export async function replaceAll(records: StoredRecord[]): Promise<void> {
  await (
    await database()
  ).withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync("DELETE FROM documents");
    for (const row of records)
      await tx.runAsync(
        "INSERT INTO documents(scope,kind,id,data,day) VALUES(?,?,?,?,?)",
        row.scope,
        row.kind,
        row.id,
        JSON.stringify(row.data),
        typeof row.data === "object" && row.data && "day" in row.data
          ? String(row.data.day)
          : null,
      );
    await tx.runAsync("DELETE FROM restore_job WHERE id=1");
  });
}
