import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadDraft, ONBOARDING_KEY } from "./setup";
import { withStorageLock } from "./maintenance";
import { dateKey } from "../utils/date";
import { normalizeDay } from "../journal/dates";
export type YearPlan = { year: number; theme: string; goals: string[] };
export async function getYearPlan(): Promise<YearPlan> {
  const [draft, theme, goals] = await Promise.all([
    loadDraft(),
    AsyncStorage.getItem("duit_year_theme"),
    AsyncStorage.getItem("doit_goals"),
  ]);
  const saved = theme ? JSON.parse(theme) : null;
  return {
    year: saved?.year ?? draft.year,
    theme: saved?.theme ?? draft.theme,
    goals: goals ? JSON.parse(goals) : draft.goals.filter(Boolean),
  };
}
export function saveYearPlan(plan: YearPlan): Promise<void> {
  return withStorageLock(async () => {
    const goals = plan.goals.map((goal) => goal.trim()).filter(Boolean);
    if (
      goals.length > 5 ||
      goals.some((goal) => goal.length > 250) ||
      plan.theme.length > 250
    )
      throw Error("Keep up to five goals.");
    const draft = await loadDraft();
    await AsyncStorage.multiSet([
      [
        "duit_year_theme",
        JSON.stringify({ year: plan.year, theme: plan.theme.trim() }),
      ],
      ["doit_goals", JSON.stringify(goals)],
      [
        ONBOARDING_KEY,
        JSON.stringify({
          ...draft,
          year: plan.year,
          theme: plan.theme.trim(),
          goals: [...goals, ...Array(5 - goals.length).fill("")],
        }),
      ],
    ]);
  });
}
export const WHEEL_COLORS = [
  "#FD85DF",
  "#76DA89",
  "#FFB35C",
  "#9178EF",
  "#60B6FF",
  "#FFE471",
  "#EF7C9D",
  "#63D4CD",
];
export type LifeSection = {
  id: string;
  name: string;
  color: string;
  score: number;
};
export type LifeReview = {
  id: string;
  reviewedOn: string;
  sections: LifeSection[];
};
export const LIFE_KEY = "duit_life_reviews";
export function initialSections(): LifeSection[] {
  return [
    "Health",
    "Relationships",
    "Work",
    "Money",
    "Personal growth",
    "Fun",
  ].map((name, index) => ({
    id: `section-${index}`,
    name,
    color: WHEEL_COLORS[index],
    score: 0,
  }));
}
export async function getLifeReviews(): Promise<LifeReview[]> {
  const raw = await AsyncStorage.getItem(LIFE_KEY);
  if (!raw) return [];
  const saved = JSON.parse(raw);
  if (saved.version !== 1 || !Array.isArray(saved.reviews))
    throw Error("Unsupported wheel data");
  return saved.reviews;
}
export function saveLifeReview(review: LifeReview): Promise<void> {
  return withStorageLock(async () => {
    if (
      review.sections.length < 2 ||
      review.sections.length > 12 ||
      review.sections.some(
        (section) =>
          !section.name.trim() ||
          section.name.length > 24 ||
          !Number.isInteger(section.score) ||
          section.score < 0 ||
          section.score > 10 ||
          !/^#[\da-f]{6}$/i.test(section.color),
      )
    )
      throw Error("Name each section and choose a level from 0 to 10.");
    const reviews = await getLifeReviews();
    // Each review is a new snapshot; older wheels are never overwritten.
    if (reviews.some((item) => item.id === review.id))
      throw Error("Review already saved");
    await AsyncStorage.setItem(
      LIFE_KEY,
      JSON.stringify({ version: 1, reviews: [...reviews, review] }),
    );
  });
}
export function nextReviewDate(review: LifeReview): Date {
  const date = new Date(review.reviewedOn);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + 1);
  date.setDate(
    Math.min(
      day,
      new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate(),
    ),
  );
  return date;
}

export async function getWheelReviewDue(
  now = new Date(),
): Promise<LifeReview | null> {
  const latest = (await getLifeReviews()).at(-1);
  if (
    !latest ||
    normalizeDay(dateKey(nextReviewDate(latest))) > normalizeDay(dateKey(now))
  )
    return null;
  const raw = await AsyncStorage.getItem("duit_life_prompt");
  const dismissed = raw ? JSON.parse(raw) : null;
  return dismissed?.id === latest.id &&
    dismissed.day === normalizeDay(dateKey(now))
    ? null
    : latest;
}
export function dismissWheelReviewPrompt(
  id: string,
  now = new Date(),
): Promise<void> {
  return withStorageLock(() =>
    AsyncStorage.setItem(
      "duit_life_prompt",
      JSON.stringify({ id, day: normalizeDay(dateKey(now)) }),
    ),
  );
}
