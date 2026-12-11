import { Photo } from "./types";
let pending: Promise<IDBDatabase> | undefined;
function database() {
  return (
    pending ??
    (pending = new Promise((resolve, reject) => {
      const request = indexedDB.open("duit-photo-web", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("photos");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }))
  );
}
async function read(photo: Photo): Promise<Blob | null> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction("photos")
      .objectStore("photos")
      .get(photo.fileName);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}
export async function writePhoto(
  photo: Photo,
  bytes: ArrayBuffer,
): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("photos", "readwrite");
    transaction
      .objectStore("photos")
      .put(new Blob([bytes], { type: photo.mimeType }), photo.fileName);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
export async function storePhoto(uri: string, photo: Photo): Promise<void> {
  const response = await fetch(uri);
  if (!response.ok) throw Error("Could not read photo");
  await writePhoto(photo, await response.arrayBuffer());
}
const urls = new Map<string, string>();
export async function photoUri(photo: Photo): Promise<string | null> {
  if (urls.has(photo.fileName)) return urls.get(photo.fileName)!;
  const blob = await read(photo);
  if (!blob) return null;
  const uri = URL.createObjectURL(blob);
  urls.set(photo.fileName, uri);
  return uri;
}
export async function photoBytes(photo: Photo): Promise<ArrayBuffer> {
  const blob = await read(photo);
  if (!blob) throw Error("Missing photo file");
  return blob.arrayBuffer();
}
