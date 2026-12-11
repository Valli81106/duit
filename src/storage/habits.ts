import AsyncStorage from "@react-native-async-storage/async-storage";
import { Habit, ONBOARDING_KEY } from "./setup";
import { dateKey } from "../utils/date";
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
      const scheduled = habits.filter((habit) =>
        habit.days.includes((date.getDay() + 6) % 7),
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
        habits: draft.habits.map(
          (habit: Habit) =>
            habits.find((saved) => saved.id === habit.id) ?? {
              ...habit,
              name: "",
              days: [],
            },
        ),
      }),
    ]);
  }
  await AsyncStorage.multiSet(pairs);
}
