import { StoredRecord, Photo } from "../journal/types";
export type ArchiveFile = { uri: string; name: string; size: number };
export type Reader = {
  read: (length: number) => Promise<Uint8Array>;
  close: () => void;
};
export type Writer = {
  write: (bytes: Uint8Array) => Promise<void>;
  close: () => Promise<void>;
};
export type FileDescription = { name: string; size: number; sha256: string };
export type Manifest = {
  format: "duit-backup";
  version: 1;
  createdAt: string;
  primaryScope: string;
  files: FileDescription[];
};
export type Snapshot = {
  storage: Record<string, string>;
  records: StoredRecord[];
  legacyPhotos: Record<string, Photo>;
};
export type PreparedBackup = {
  manifest: Manifest;
  snapshot: Snapshot;
  files: Map<string, ArchiveFile>;
};
