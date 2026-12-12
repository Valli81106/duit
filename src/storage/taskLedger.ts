import AsyncStorage from "@react-native-async-storage/async-storage";
import { Task } from "../types";
import { dateKey } from "../utils/date";
import { normalizeDay } from "../journal/dates";
import { getColorTags } from "./tags";
import { withStorageLock } from "./maintenance";

const KEY = "duit_task_ledger";
type Entry = {
  task: Task;
  createdOn: string;
  completedOn: string | null;
  deleted: boolean;
};
type Ledger = { version: 1; entries: Entry[] };
async function readLedger(): Promise<Ledger> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw) {
    const ledger = JSON.parse(raw) as Ledger;
    if (ledger.version !== 1 || !Array.isArray(ledger.entries))
      throw Error("Unsupported task data");
    return ledger;
  }
  // Import old day lists without rewriting them. A task's latest appearance wins.
  const keys = (await AsyncStorage.getAllKeys())
    .filter((key) => /^tasks-\d{4}-\d{1,2}-\d{1,2}$/.test(key))
    .sort((a, b) =>
      normalizeDay(a.slice(6)).localeCompare(normalizeDay(b.slice(6))),
    );
  const entries = new Map<string, Entry>();
  for (const [key, value] of await AsyncStorage.multiGet(keys)) {
    const day = normalizeDay(key.slice(6));
    for (const task of (value ? JSON.parse(value) : []) as Task[]) {
      const previous = entries.get(task.id);
      entries.set(task.id, {
        task,
        createdOn: previous?.createdOn ?? day,
        completedOn: task.done
          ? previous?.task.done
            ? previous.completedOn
            : day
          : null,
        deleted: false,
      });
    }
  }
  return { version: 1, entries: [...entries.values()] };
}
function visible(entry: Entry, day: string) {
  return (
    !entry.deleted &&
    entry.createdOn <= day &&
    (!entry.task.done || entry.completedOn === day)
  );
}
export async function getDailyTasks(
  day = dateKey(new Date()),
): Promise<Task[]> {
  const ledger = await readLedger(),
    normalized = normalizeDay(day);
  return ledger.entries
    .filter((entry) => visible(entry, normalized))
    .map((entry) => entry.task);
}
export function saveDailyTasks(
  tasks: Task[],
  day: string,
  taggedTask?: Task,
): Promise<void> {
  return withStorageLock(async () => {
    const ledger = await readLedger(),
      normalized = normalizeDay(day);
    const incoming = new Map(tasks.map((task) => [task.id, task]));
    ledger.entries = ledger.entries.map((entry) => {
      if (!visible(entry, normalized)) return entry;
      const task = incoming.get(entry.task.id);
      if (!task) return { ...entry, deleted: true };
      incoming.delete(task.id);
      return {
        ...entry,
        task,
        completedOn: task.done ? (entry.completedOn ?? normalized) : null,
      };
    });
    for (const task of incoming.values()) {
      if (ledger.entries.some((entry) => entry.task.id === task.id))
        throw Error("Task is no longer editable on this day");
      ledger.entries.push({
        task,
        createdOn: normalized,
        completedOn: task.done ? normalized : null,
        deleted: false,
      });
    }
    const pairs: [string, string][] = [[KEY, JSON.stringify(ledger)]];
    if (taggedTask?.color && taggedTask.tag?.trim()) {
      const tags = await getColorTags();
      tags[taggedTask.color] = taggedTask.tag.trim();
      pairs.push(["duit_color_tags", JSON.stringify(tags)]);
    }
    // One canonical ledger prevents carried tasks reappearing after completion/deletion.
    await AsyncStorage.multiSet(pairs);
  });
}
export async function getCompletedTaskCount(): Promise<number> {
  return (await readLedger()).entries.filter(
    (entry) => entry.task.done && entry.completedOn,
  ).length;
}
