import AsyncStorage from "@react-native-async-storage/async-storage";
import { Task } from "../types";
export type ColorTags = Record<string, string>;
const KEY = "duit_color_tags";
export async function getColorTags(): Promise<ColorTags> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw) return JSON.parse(raw);
  // Import existing task tags once so previously named colors are reusable too.
  const keys = (await AsyncStorage.getAllKeys()).filter((key) =>
    key.startsWith("tasks-"),
  );
  const entries = await AsyncStorage.multiGet(keys);
  const tags: ColorTags = {};
  for (const [, value] of entries) {
    for (const task of (value ? JSON.parse(value) : []) as Task[]) {
      if (task.color && task.tag?.trim()) tags[task.color] = task.tag.trim();
    }
  }
  await AsyncStorage.setItem(KEY, JSON.stringify(tags));
  return tags;
}
export async function saveTaggedTasks(
  tasks: Task[],
  day: string,
  task: Task,
): Promise<void> {
  const tags = await getColorTags();
  if (task.color && task.tag?.trim()) tags[task.color] = task.tag.trim();
  await AsyncStorage.multiSet([
    [`tasks-${day}`, JSON.stringify(tasks)],
    [KEY, JSON.stringify(tags)],
  ]);
}
