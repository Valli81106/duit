// User data only. Sessions, account bindings and backup-control keys never leave the device.
export function isDataKey(key: string): boolean {
  return (
    key.startsWith("tasks-") ||
    key.startsWith("habit-progress-") ||
    key.startsWith("log-") ||
    key === "goal_progress" ||
    ((key.startsWith("duit_") || key.startsWith("doit_")) &&
      !key.startsWith("duit_cloud_") &&
      !key.startsWith("duit_backup_") &&
      !/token|secret|password|credential/i.test(key))
  );
}
