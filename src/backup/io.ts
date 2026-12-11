import { Directory, File, FileMode, Paths } from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { randomUUID } from "../utils/id";
import { ArchiveFile, Reader, Writer } from "./types";

export async function makeFile(
  name: string,
  persistent = false,
): Promise<ArchiveFile> {
  const folder = new Directory(
    persistent ? Paths.document : Paths.cache,
    "duit-backups",
  );
  await folder.create({ idempotent: true, intermediates: true });
  const file = new File(folder, `${randomUUID()}-${name}`);
  await file.create();
  return { uri: file.uri, name, size: 0 };
}
export async function openReader(file: ArchiveFile): Promise<Reader> {
  const handle = new File(file.uri).open(FileMode.ReadOnly);
  return { read: (n) => handle.readBytes(n), close: () => handle.close() };
}
export async function openWriter(file: ArchiveFile): Promise<Writer> {
  const target = new File(file.uri),
    handle = target.open(FileMode.Truncate);
  return {
    write: (bytes) => handle.writeBytes(bytes),
    close: async () => {
      handle.close();
      file.size = target.size;
    },
  };
}
export async function removeFile(file: ArchiveFile): Promise<void> {
  const target = new File(file.uri);
  if (target.exists) await target.delete();
}
export async function fileInfo(
  uri: string,
  name = "Device recovery copy",
): Promise<ArchiveFile> {
  const file = new File(uri);
  if (!file.exists) throw Error("Backup file is no longer available.");
  return { uri, name, size: file.size };
}
export async function pickBackup(): Promise<ArchiveFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "*/*",
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name,
    size: asset.size ?? new File(asset.uri).size,
  };
}
export async function saveToPhone(source: ArchiveFile): Promise<ArchiveFile> {
  const directory = await Directory.pickDirectoryAsync();
  if (
    [Paths.document.uri, Paths.cache.uri].some((root) =>
      directory.uri.startsWith(root),
    )
  )
    throw Error(
      "Choose a folder outside Duit, such as Documents/Duit Backups, so it survives uninstalling.",
    );
  const destination = directory.createFile(
    source.name,
    "application/octet-stream",
  );
  const result = { uri: destination.uri, name: source.name, size: 0 };
  const reader = await openReader(source),
    writer = await openWriter(result);
  try {
    for (;;) {
      const bytes = await reader.read(256 * 1024);
      if (!bytes.length) break;
      await writer.write(bytes);
    }
  } finally {
    reader.close();
    await writer.close();
  }
  return result;
}
export async function shareBackup(file: ArchiveFile): Promise<void> {
  if (!(await Sharing.isAvailableAsync()))
    throw Error(
      "Sharing is unavailable. Save the backup to a phone folder instead.",
    );
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/octet-stream",
    dialogTitle: "Save Duit backup",
    UTI: "public.data",
  });
}
export async function readBytes(file: ArchiveFile): Promise<Uint8Array> {
  return new File(file.uri).bytes();
}
