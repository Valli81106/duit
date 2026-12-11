import { StoredRecord } from "./types";
let pending: Promise<IDBDatabase> | undefined;
function database() {
  if (!pending)
    pending = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("duit-journal-web", 3);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("restore"))
          request.result.createObjectStore("restore");
        const store = request.result.objectStoreNames.contains("documents")
          ? request.transaction!.objectStore("documents")
          : request.result.createObjectStore("documents", {
              keyPath: ["scope", "kind", "id"],
            });
        if (!store.indexNames.contains("by-day"))
          store.createIndex("by-day", ["scope", "kind", "day"]);
        const cursor = store.openCursor();
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (item) {
            item.update({ ...item.value, day: item.value.data?.day ?? "" });
            item.continue();
          }
        };
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      pending = undefined;
      throw error;
    });
  return pending;
}

export async function exportAll(): Promise<StoredRecord[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const req = db.transaction("documents").objectStore("documents").getAll();
    req.onsuccess = () =>
      resolve(
        req.result.map(({ scope, kind, id, data }) => ({
          scope,
          kind,
          id,
          data,
        })),
      );
    req.onerror = () => reject(req.error);
  });
}
export async function restoreJob<T>(): Promise<T | null> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const req = db.transaction("restore").objectStore("restore").get(1);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}
export async function prepareRestore(data: unknown): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("restore", "readwrite");
    tx.objectStore("restore").put(data, 1);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function replaceAll(records: StoredRecord[]): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["documents", "restore"], "readwrite"),
      store = tx.objectStore("documents");
    store.clear();
    for (const row of records)
      store.put({
        ...row,
        day:
          typeof row.data === "object" && row.data && "day" in row.data
            ? String(row.data.day)
            : "",
      });
    tx.objectStore("restore").delete(1);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function read<T>(
  scope: string,
  kind: string,
  id: string,
): Promise<T | null> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction("documents")
      .objectStore("documents")
      .get([scope, kind, id]);
    request.onsuccess = () => resolve(request.result?.data ?? null);
    request.onerror = () => reject(request.error);
  });
}
export async function list<T>(scope: string, kind: string): Promise<T[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction("documents")
      .objectStore("documents")
      .getAll(IDBKeyRange.bound([scope, kind, ""], [scope, kind, "\uffff"]));
    request.onsuccess = () => resolve(request.result.map((row) => row.data));
    request.onerror = () => reject(request.error);
  });
}
export async function commit(records: StoredRecord[]): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("documents", "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error ?? Error("Storage transaction aborted"));
    for (const record of records)
      transaction.objectStore("documents").put({
        ...record,
        day:
          typeof record.data === "object" && record.data && "day" in record.data
            ? String(record.data.day)
            : "",
      });
  });
}

export async function listRange<T>(
  scope: string,
  kind: string,
  start: string,
  end: string,
): Promise<T[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction("documents")
      .objectStore("documents")
      .index("by-day")
      .getAll(
        IDBKeyRange.bound(
          [scope, kind, start],
          [scope, kind, end],
          false,
          true,
        ),
      );
    request.onsuccess = () => resolve(request.result.map((row) => row.data));
    request.onerror = () => reject(request.error);
  });
}
