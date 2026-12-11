import { openDatabaseAsync, SQLiteDatabase } from "expo-sqlite";
import { StoredRecord } from "./types";
let pending: Promise<SQLiteDatabase> | undefined;
function database() {
  if (!pending)
    pending = (async () => {
      const db = await openDatabaseAsync("duit-journal-v1.db");
      await db.execAsync(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS documents (scope TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(scope,kind,id));
      CREATE INDEX IF NOT EXISTS documents_by_kind ON documents(scope,kind);`);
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
