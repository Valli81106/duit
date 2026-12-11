import { SubTask, Task } from "../types";
export type { SubSubTask, SubTask, Task } from "../types";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dateKey } from "../utils/date";
export const getTodayKey = () => dateKey(new Date());
export async function getTasks(day = getTodayKey()): Promise<Task[]> {
  const raw = await AsyncStorage.getItem(`tasks-${day}`);
  return raw ? JSON.parse(raw) : [];
}
export const saveTasks = (tasks: Task[], day = getTodayKey()) =>
  AsyncStorage.setItem(`tasks-${day}`, JSON.stringify(tasks));
export const makeId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
export function toggleTask(task: Task): Task {
  const done = !task.done;
  return {
    ...task,
    done,
    subTasks: task.subTasks.map((sub) => ({
      ...sub,
      done,
      subTasks: sub.subTasks.map((child) => ({ ...child, done })),
    })),
  };
}
export function toggleSubTask(task: Task, id: string): Task {
  const subTasks: SubTask[] = task.subTasks.map((sub) =>
    sub.id === id
      ? {
          ...sub,
          done: !sub.done,
          subTasks: sub.subTasks.map((child) => ({
            ...child,
            done: !sub.done,
          })),
        }
      : sub,
  );
  return {
    ...task,
    subTasks,
    done: subTasks.length > 0 && subTasks.every((sub) => sub.done),
  };
}
