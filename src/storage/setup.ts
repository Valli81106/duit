import AsyncStorage from "@react-native-async-storage/async-storage";
import { CalendarEvent } from "../types";

export const ONBOARDING_KEY = "duit_onboarding_v2";
export type Habit = {
  id: string;
  name: string;
  days: number[];
  createdOn?: string;
};
export type OnboardingData = {
  name: string;
  events: CalendarEvent[];
  habits: Habit[];
  theme: string;
  year: number;
  goals: string[];
  step: number;
};
export const createDraft = (): OnboardingData => ({
  name: "",
  events: [],
  habits: Array.from({ length: 3 }, (_, i) => ({
    id: `habit-${i}`,
    name: "",
    days: [],
  })),
  theme: "",
  year: new Date().getFullYear() + 1,
  goals: ["", "", "", "", ""],
  step: 0,
});
export async function loadDraft(): Promise<OnboardingData> {
  const raw = await AsyncStorage.getItem(ONBOARDING_KEY);
  return raw ? { ...createDraft(), ...JSON.parse(raw) } : createDraft();
}
export const saveDraft = (data: OnboardingData) =>
  AsyncStorage.setItem(ONBOARDING_KEY, JSON.stringify(data));
export async function finishOnboarding(data: OnboardingData) {
  const rawEvents = await AsyncStorage.getItem("doit_calendar_events");
  const events: CalendarEvent[] = rawEvents ? JSON.parse(rawEvents) : [];
  const merged = new Map(
    [...events, ...data.events].map((event) => [event.id, event]),
  );
  const rawUser = await AsyncStorage.getItem("duit_user");
  const user = rawUser ? JSON.parse(rawUser) : {};
  await AsyncStorage.multiSet([
    [ONBOARDING_KEY, JSON.stringify(data)],
    ["doit_user_name", data.name.trim()],
    ["doit_calendar_events", JSON.stringify([...merged.values()])],
    [
      "doit_goals",
      JSON.stringify(data.goals.map((goal) => goal.trim()).filter(Boolean)),
    ],
    [
      "duit_habits",
      JSON.stringify(
        data.habits
          .filter((habit) => habit.name.trim())
          .map((habit) => ({ ...habit, name: habit.name.trim() })),
      ),
    ],
    [
      "duit_year_theme",
      JSON.stringify({ year: data.year, theme: data.theme.trim() }),
    ],
  ]);
  // Mark completion only after the answers have been written successfully.
  await AsyncStorage.setItem(
    "duit_user",
    JSON.stringify({
      ...user,
      id: user.id ?? "local-user",
      name: data.name.trim(),
      onboarded: true,
    }),
  );
}
