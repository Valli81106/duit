import { randomUUID } from "../utils/id";
import { ArchiveFile, Reader, Writer } from "./types";
const temporary = new Map<string, Blob>();
function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("duit-backup-recovery", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function blob(uri: string): Promise<Blob> {
  if (uri.startsWith("blob:") || uri.startsWith("data:")) {
    const response = await fetch(uri);
    if (!response.ok) throw Error("Could not read photo.");
    return response.blob();
  }
  if (temporary.has(uri)) return temporary.get(uri)!;
  const database = await db();
  try {
    return await new Promise((resolve, reject) => {
      const req = database.transaction("files").objectStore("files").get(uri);
      req.onsuccess = () =>
        req.result
          ? resolve(req.result)
          : reject(Error("Backup file is no longer available."));
      req.onerror = () => reject(req.error);
    });
  } finally {
    database.close();
  }
}
export async function makeFile(
  name: string,
  persistent = false,
): Promise<ArchiveFile> {
  return {
    uri: `${persistent ? "safety" : "temp"}:${randomUUID()}`,
    name,
    size: 0,
  };
}
export async function openReader(file: ArchiveFile): Promise<Reader> {
  const source = await blob(file.uri);
  let offset = 0;
  return {
    read: async (n) => {
      const bytes = new Uint8Array(
        await source.slice(offset, offset + n).arrayBuffer(),
      );
      offset += bytes.length;
      return bytes;
    },
    close: () => {},
  };
}
export async function openWriter(file: ArchiveFile): Promise<Writer> {
  const parts: BlobPart[] = [];
  return {
    write: async (bytes) => {
      parts.push(bytes.slice().buffer);
    },
    close: async () => {
      const data = new Blob(parts, { type: "application/octet-stream" });
      file.size = data.size;
      if (file.uri.startsWith("safety:")) {
        const database = await db();
        try {
          await new Promise<void>((resolve, reject) => {
            const tx = database.transaction("files", "readwrite");
            tx.objectStore("files").put(data, file.uri);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        } finally {
          database.close();
        }
      } else temporary.set(file.uri, data);
    },
  };
}
export async function removeFile(file: ArchiveFile): Promise<void> {
  temporary.delete(file.uri);
}
export async function fileInfo(
  uri: string,
  name = "Device recovery copy",
): Promise<ArchiveFile> {
  return { uri, name, size: (await blob(uri)).size };
}
export async function pickBackup(): Promise<ArchiveFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".duitbackup,application/octet-stream";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const uri = `temp:${randomUUID()}`;
      temporary.set(uri, file);
      resolve({ uri, name: file.name, size: file.size });
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
export async function saveToPhone(file: ArchiveFile): Promise<ArchiveFile> {
  const url = URL.createObjectURL(await blob(file.uri));
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return file;
}
export async function shareBackup(file: ArchiveFile): Promise<void> {
  await saveToPhone(file);
}
export async function readBytes(file: ArchiveFile): Promise<Uint8Array> {
  return new Uint8Array(await (await blob(file.uri)).arrayBuffer());
}
