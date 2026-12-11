import { Directory, File, Paths } from "expo-file-system";
import { Photo } from "./types";
function file(photo: Photo) {
  if (!/^[a-zA-Z0-9.-]+$/.test(photo.fileName))
    throw Error("Invalid photo file name");
  return new File(Paths.document, "duit-journal-media", photo.fileName);
}
export async function storePhoto(uri: string, photo: Photo): Promise<void> {
  const directory = new Directory(Paths.document, "duit-journal-media");
  await directory.create({ idempotent: true, intermediates: true });
  const destination = file(photo);
  if (!destination.exists) await new File(uri).copy(destination);
  if (!destination.exists || !destination.size)
    throw Error("Photo could not be copied safely");
}
export async function photoUri(photo: Photo): Promise<string | null> {
  const source = file(photo);
  return source.exists ? source.uri : null;
}
export const photoBytes = (photo: Photo) => file(photo).arrayBuffer();
export async function writePhoto(
  photo: Photo,
  bytes: ArrayBuffer,
): Promise<void> {
  const directory = new Directory(Paths.document, "duit-journal-media");
  await directory.create({ idempotent: true, intermediates: true });
  const destination = file(photo);
  await destination.write(new Uint8Array(bytes));
  if (!destination.exists || !destination.size)
    throw Error("Photo restore failed");
}
