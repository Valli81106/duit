const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const ts = require("typescript");
const records = new Map();
let fail = false;
const storage = {
  getAllKeys: async () => [...records.keys()],
  getItem: async (key) => records.get(key) ?? null,
  multiGet: async (keys) => keys.map((key) => [key, records.get(key) ?? null]),
  setItem: async (key, value) => {
    if (fail) throw Error("disk full");
    records.set(key, value);
  },
  multiSet: async (pairs) => {
    if (fail) throw Error("disk full");
    pairs.forEach(([key, value]) => records.set(key, value));
  },
};
const cache = new Map();
function load(file) {
  const resolved = path.resolve(file);
  if (resolved.endsWith(".json"))
    return JSON.parse(fs.readFileSync(resolved, "utf8"));
  if (cache.has(resolved)) return cache.get(resolved);
  const result = {};
  cache.set(resolved, result);
  const source = ts.transpileModule(fs.readFileSync(resolved, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInNewContext(source, {
    exports: result,
    require: (id) =>
      id.includes("async-storage")
        ? { __esModule: true, default: storage }
        : load(
            path.resolve(
              path.dirname(resolved),
              id.endsWith(".json") ? id : id + ".ts",
            ),
          ),
  });
  return result;
}
(async () => {
  const dates = load("src/utils/date.ts");
  const tasks = load("src/storage/tasks.ts");
  const habits = load("src/storage/habits.ts");
  const week = dates.weekOf(new Date(2027, 0, 3));
  assert.equal(dates.dateKey(week[0]), "2026-12-28");
  assert.equal(dates.dateKey(week[6]), "2027-1-3");
  const task = {
    id: "a",
    label: "Portfolio",
    dateKey: "2026-12-11",
    done: false,
    tag: "work",
    color: "#FF8A22",
    subTasks: [
      { id: "b", label: "Design", done: false, subTasks: [] },
      { id: "c", label: "Code", done: false, subTasks: [] },
    ],
  };
  const checked = tasks.toggleTask(task);
  assert.equal(checked.done, true);
  assert.equal(
    checked.subTasks.every((sub) => sub.done),
    true,
  );
  assert.equal(task.done, false);
  const partial = tasks.toggleSubTask(task, "b");
  assert.equal(partial.done, false);
  assert.equal(tasks.toggleSubTask(partial, "c").done, true);
  await tasks.saveTasks([checked], task.dateKey);
  assert.equal((await tasks.getTasks(task.dateKey))[0].tag, "work");
  assert.equal((await tasks.getTasks("2026-12-12")).length, 0);
  const habit = { id: "h", name: "Workout", days: [0, 2, 4] };
  records.set("duit_habits", JSON.stringify([habit]));
  records.set(
    "duit_onboarding_v2",
    JSON.stringify({ name: "Valli", habits: [habit] }),
  );
  const monday = new Date(2026, 0, 5);
  const oldWeek = dates.weekOf(monday);
  await habits.saveHabitProgress(dates.dateKey(monday), ["h"], [habit]);
  await habits.saveHabits([]);
  assert.equal((await habits.getHabits()).length, 0);
  assert.equal(
    JSON.parse(records.get("duit_onboarding_v2")).habits.filter((habit) =>
      habit.name.trim(),
    ).length,
    0,
  );
  assert.equal(JSON.parse(records.get("duit_onboarding_v2")).name, "Valli");
  const history = await habits.getWeekHabits(oldWeek, []);
  assert.equal(history["2026-1-5"].scheduled[0].name, "Workout");
  assert.equal(history["2026-1-5"].done[0], "h");
  const schedule = await habits.getWeekHabits(dates.weekOf(new Date()), [
    habit,
  ]);
  const today = dates.dateKey(new Date());
  assert.equal(
    schedule[today].scheduled.length,
    habit.days.includes((new Date().getDay() + 6) % 7) ? 1 : 0,
  );
  const tags = load("src/storage/tags.ts");
  assert.equal(
    (await tags.getColorTags())["#FF8A22"],
    "work",
    "existing task tags should migrate",
  );
  await tags.saveTaggedTasks(
    [{ ...task, tag: "personal", color: "#FD85DF" }],
    task.dateKey,
    { ...task, tag: "personal", color: "#FD85DF" },
  );
  assert.equal((await tags.getColorTags())["#FD85DF"], "personal");
  assert.equal(
    (await tags.getColorTags())["#FF8A22"],
    "work",
    "new associations must preserve other colors",
  );
  await tasks.saveTasks([], task.dateKey);
  assert.equal(
    (await tags.getColorTags())["#FD85DF"],
    "personal",
    "tags must survive task deletion",
  );
  await tasks.saveTasks([checked], task.dateKey);
  fail = true;
  await assert.rejects(tasks.saveTasks([], task.dateKey), /disk full/);
  assert.equal(JSON.parse(records.get("tasks-" + task.dateKey)).length, 1);
  fail = false;
  records.clear();
  const ledger = load("src/storage/taskLedger.ts");
  // Legacy tasks carry across missed days, month/year boundaries and reloads.
  records.set(
    "tasks-2026-12-30",
    JSON.stringify([task, { ...checked, id: "old-completed" }]),
  );
  assert.equal((await ledger.getDailyTasks("2027-1-2")).length, 1);
  const pending = (await ledger.getDailyTasks("2027-1-2"))[0];
  assert.equal(pending.tag, "work");
  assert.equal(pending.subTasks.length, 2);
  await ledger.saveDailyTasks([pending], "2027-1-2", pending);
  assert.equal((await ledger.getDailyTasks("2027-2-1")).length, 1);
  await ledger.saveDailyTasks([tasks.toggleTask(pending)], "2027-2-1");
  assert.equal((await ledger.getDailyTasks("2027-2-1"))[0].done, true);
  assert.equal((await ledger.getDailyTasks("2027-2-2")).length, 0);
  assert.equal(await ledger.getCompletedTaskCount(), 2);
  // Unchecking does not double-count; deleting a carried task cannot resurrect it.
  await ledger.saveDailyTasks([pending], "2027-2-1");
  assert.equal(await ledger.getCompletedTaskCount(), 1);
  await ledger.saveDailyTasks([], "2027-2-2");
  assert.equal((await ledger.getDailyTasks("2027-3-1")).length, 0);
  assert.equal((await tags.getColorTags())["#FF8A22"], "work");
  fail = true;
  await assert.rejects(
    ledger.saveDailyTasks([{ ...task, id: "new" }], "2027-3-1"),
    /disk full/,
  );
  fail = false;
  assert.equal((await ledger.getDailyTasks("2027-3-1")).length, 0);
  const profile = load("src/storage/profile.ts");
  await profile.saveYearPlan({
    year: 2027,
    theme: "Create",
    goals: ["One", "", "Two"],
  });
  assert.equal((await profile.getYearPlan()).goals.length, 2);
  assert.equal(JSON.parse(records.get("duit_onboarding_v2")).theme, "Create");
  await assert.rejects(
    profile.saveYearPlan({
      year: 2027,
      theme: "Bad",
      goals: Array(6).fill("Goal"),
    }),
    /five goals/,
  );
  assert.equal((await profile.getYearPlan()).theme, "Create");
  const sections = profile.initialSections();
  sections[0].score = 7;
  await profile.saveLifeReview({
    id: "first",
    reviewedOn: "2026-12-31T12:00:00Z",
    sections,
  });
  await profile.saveLifeReview({
    id: "second",
    reviewedOn: "2027-03-31T12:00:00Z",
    sections: sections.map((s) => ({ ...s, score: 9 })),
  });
  const reviews = await profile.getLifeReviews();
  assert.equal(reviews.length, 2);
  assert.equal(reviews[0].sections[0].score, 7);
  assert.equal(reviews[1].sections[0].score, 9);
  assert.equal(profile.nextReviewDate(reviews[0]).getMonth(), 0);
  assert.equal(
    profile.nextReviewDate(reviews[1]).getDate(),
    30,
    "March 31 clamps to April 30",
  );
  assert.equal(await profile.getWheelReviewDue(new Date(2027, 3, 29)), null);
  assert.equal(
    (await profile.getWheelReviewDue(new Date(2027, 4, 1))).id,
    "second",
  );
  await profile.dismissWheelReviewPrompt("second", new Date(2027, 4, 1));
  assert.equal(await profile.getWheelReviewDue(new Date(2027, 4, 1, 23)), null);
  assert.equal(
    (await profile.getWheelReviewDue(new Date(2027, 4, 2))).id,
    "second",
  );
  await assert.rejects(
    profile.saveLifeReview({
      id: "bad",
      reviewedOn: "2027-04-01T12:00:00Z",
      sections: [{ ...sections[0], score: 11 }, sections[1]],
    }),
    /level/,
  );
  assert.equal((await profile.getLifeReviews()).length, 2);
  // A missed calendar date breaks the streak, even if later habits are deleted.
  records.set(
    "habit-progress-2026-1-5",
    JSON.stringify({ done: ["h"], scheduled: [habit] }),
  );
  records.set("habit-progress-2026-1-6", JSON.stringify(["h"]));
  records.set(
    "habit-progress-2026-1-8",
    JSON.stringify({ done: ["h"], scheduled: [] }),
  );
  assert.equal(await habits.getLongestHabitStreak(), 2);
  await habits.saveHabits([
    { ...habit, id: "new-habit", createdOn: "2027-01-01" },
  ]);
  assert.equal(
    JSON.parse(records.get("duit_onboarding_v2")).habits.some(
      (h) => h.id === "new-habit",
    ),
    true,
  );
  const past = await habits.getWeekHabits(
    [new Date(2026, 0, 5)],
    await habits.getHabits(),
  );
  assert.equal(
    past["2026-1-5"].scheduled.some((h) => h.id === "new-habit"),
    false,
  );
  const quote = load("src/utils/quote.ts");
  const annual = Array.from({ length: 365 }, (_, i) =>
    quote.dailyQuote(new Date(2027, 0, i + 1)),
  );
  assert.equal(new Set(annual.slice(0, 80)).size, 80);
  assert.equal(
    quote.dailyQuote(new Date(2027, 0, 1, 1)),
    quote.dailyQuote(new Date(2027, 0, 1, 23)),
  );
  assert.equal(annual.every(Boolean), true);
  console.log(
    "PASS: daily state, legacy task migration, carryover, completion history, deletion, failed writes, five-goal limit, wheel history, streak gaps and daily quotes",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
