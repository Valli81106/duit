import AsyncStorage from "@react-native-async-storage/async-storage";
import { Habit, ONBOARDING_KEY } from "./setup";
import { dateKey } from "../utils/date";
import { normalizeDay } from "../journal/dates";
export type DailyHabits = { scheduled: Habit[]; done: string[] };
export async function getHabits(): Promise<Habit[]> {
  const raw = await AsyncStorage.getItem("duit_habits");
  return raw ? JSON.parse(raw) : [];
}
export async function getWeekHabits(
  dates: Date[],
  habits: Habit[],
): Promise<Record<string, DailyHabits>> {
  const entries = await AsyncStorage.multiGet(
    dates.map((date) => `habit-progress-${dateKey(date)}`),
  );
  const today = dateKey(new Date());
  return Object.fromEntries(
    dates.map((date, i) => {
      const key = dateKey(date);
      const saved = entries[i][1] ? JSON.parse(entries[i][1]!) : null;
      const scheduled = habits.filter(
        (habit) =>
          habit.days.includes((date.getDay() + 6) % 7) &&
          (!habit.createdOn || habit.createdOn <= normalizeDay(key)),
      );
      // Snapshots preserve past schedules when habits are later removed.
      return [
        key,
        {
          scheduled:
            key !== today && saved && !Array.isArray(saved)
              ? saved.scheduled
              : scheduled,
          done: Array.isArray(saved) ? saved : (saved?.done ?? []),
        },
      ];
    }),
  );
}
export const saveHabitProgress = (
  day: string,
  done: string[],
  scheduled: Habit[],
) =>
  AsyncStorage.setItem(
    `habit-progress-${day}`,
    JSON.stringify({ done, scheduled }),
  );
export async function saveHabits(habits: Habit[]) {
  const raw = await AsyncStorage.getItem(ONBOARDING_KEY);
  const pairs: [string, string][] = [["duit_habits", JSON.stringify(habits)]];
  if (raw) {
    const draft = JSON.parse(raw);
    pairs.push([
      ONBOARDING_KEY,
      JSON.stringify({
        ...draft,
        habits: [
          ...draft.habits.map(
            (habit: Habit) =>
              habits.find((saved) => saved.id === habit.id) ?? {
                ...habit,
                name: "",
                days: [],
              },
          ),
          ...habits.filter(
            (habit) =>
              !draft.habits.some((item: Habit) => item.id === habit.id),
          ),
        ],
      }),
    ]);
  }
  await AsyncStorage.multiSet(pairs);
}

/** Consecutive local calendar days with at least one completed habit. */
export async function getLongestHabitStreak(): Promise<number> {
  const keys = (await AsyncStorage.getAllKeys()).filter((key) =>
    key.startsWith("habit-progress-"),
  );
  const days = new Set<string>();
  const today = normalizeDay(dateKey(new Date()));
  for (const [key, value] of await AsyncStorage.multiGet(keys)) {
    const saved = value ? JSON.parse(value) : null;
    const done: string[] = Array.isArray(saved) ? saved : (saved?.done ?? []);
    const day = normalizeDay(key.slice("habit-progress-".length));
    if (done.length && day <= today) days.add(day);
  }
  let longest = 0,
    streak = 0,
    previous: string | null = null;
  for (const day of [...days].sort()) {
    const [y, m, d] = day.split("-").map(Number);
    const yesterday = normalizeDay(dateKey(new Date(y, m - 1, d - 1)));
    streak = previous === yesterday ? streak + 1 : 1;
    longest = Math.max(longest, streak);
    previous = day;
  }
  return longest;
}
