let tail: Promise<unknown> = Promise.resolve();
/** Cloud sync and local backup/restore must never write at the same time. */
export function withStorageLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = tail.catch(() => {}).then(operation);
  tail = result;
  return result;
}
