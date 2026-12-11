export type Photo = {
  id: string;
  fileName: string;
  mimeType: string;
  remotePath?: string;
  missing?: boolean;
  legacySource?: string;
};
export type Journal = {
  day: string;
  text: string;
  photos: Photo[];
  revision: string;
  updatedAt: string;
  synced: boolean;
};
export type JournalEvent = {
  id: string;
  day: string;
  name: string;
  color: string;
  updatedAt: string;
  synced: boolean;
};
export type StoredRecord = {
  scope: string;
  kind: string;
  id: string;
  data: unknown;
};
export type JournalRevision = Journal & { deviceId: string };
export const DEVICE_SCOPE = "device";
