import AsyncStorage from "@react-native-async-storage/async-storage";
import * as driver from "../journal/driver";
import { StoredRecord } from "../journal/types";
import { isDataKey } from "./keys";
export type RestorePlan = {
  storage: Record<string, string>;
  records: StoredRecord[];
  primaryScope: string;
};
/** Replays an interrupted cross-store restore before any screen can read data. */
let recovering: Promise<void> | undefined;
export function finishPendingRestore(): Promise<void> {
  return (
    recovering ??
    (recovering = applyPendingRestore().finally(() => {
      recovering = undefined;
    }))
  );
}
async function applyPendingRestore(): Promise<void> {
  const plan = await driver.restoreJob<RestorePlan>();
  if (!plan) return;
  const remove = (await AsyncStorage.getAllKeys()).filter(
    (key) => isDataKey(key) && !(key in plan.storage),
  );
  if (remove.length) await AsyncStorage.multiRemove(remove);
  await AsyncStorage.multiSet(Object.entries(plan.storage));
  if (plan.primaryScope === "device")
    await AsyncStorage.removeItem("duit_cloud_account");
  else {
    await AsyncStorage.setItem("duit_cloud_account", plan.primaryScope);
    await AsyncStorage.setItem(
      `duit_cloud_restored:${plan.primaryScope}`,
      "true",
    );
  }
  await driver.replaceAll(plan.records);
}
