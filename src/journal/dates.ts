export const MIN_DAY = "2026-12-01";
export const JOURNAL_BLUE = "#000DFF";
export function dayString(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function dayDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  const result = new Date(year, month - 1, date);
  if (
    !year ||
    !month ||
    !date ||
    dayString(result) !==
      `${year}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`
  )
    throw Error("Invalid date");
  return result;
}
export function normalizeDay(day: string): string {
  return dayString(dayDate(day));
}
export function moveDay(day: string, amount: number): string {
  const date = dayDate(day);
  date.setDate(date.getDate() + amount);
  return dayString(date);
}
export function clampDay(day: string): string {
  return day < MIN_DAY ? MIN_DAY : day > dayString() ? dayString() : day;
}
export function dateLabel(day: string): string {
  const date = dayDate(day),
    n = date.getDate();
  const suffix =
    n % 100 >= 11 && n % 100 <= 13
      ? "th"
      : n % 10 === 1
        ? "st"
        : n % 10 === 2
          ? "nd"
          : n % 10 === 3
            ? "rd"
            : "th";
  return `${n}${suffix} ${date.toLocaleString("en-GB", { month: "short" })}`;
}
export function monthDays(month: string): (string | null)[] {
  const date = dayDate(`${month}-01`),
    offset = (date.getDay() + 6) % 7;
  return [
    ...Array<null>(offset).fill(null),
    ...Array.from(
      {
        length: new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate(),
      },
      (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
    ),
  ];
}
