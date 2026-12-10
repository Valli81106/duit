const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const source = ts.transpileModule(
  fs.readFileSync("src/storage/setup.ts", "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  },
).outputText;
const values = new Map();
let failWrites = false;
const storage = {
  getItem: async (key) => values.get(key) ?? null,
  setItem: async (key, value) => {
    if (failWrites) throw Error("disk full");
    values.set(key, value);
  },
  multiSet: async (pairs) => {
    if (failWrites) throw Error("disk full");
    pairs.forEach(([key, value]) => values.set(key, value));
  },
};
const exportsObject = {};
vm.runInNewContext(source, {
  exports: exportsObject,
  require: () => ({ __esModule: true, default: storage }),
});
(async () => {
  const {
    createDraft,
    loadDraft,
    saveDraft,
    finishOnboarding,
    ONBOARDING_KEY,
  } = exportsObject;
  const draft = createDraft();
  draft.name = "  Valli  ";
  draft.goals = ["Read", "", "  Walk  ", "", ""];
  draft.habits[0] = { id: "h1", name: "  Workout  ", days: [0, 2, 4] };
  draft.events = [
    {
      id: "new",
      day: 1,
      month: 1,
      year: 2027,
      name: "New year",
      color: "pink",
    },
  ];
  draft.step = 4;
  await saveDraft(draft);
  assert.equal((await loadDraft()).step, 4);
  assert.equal((await loadDraft()).habits[0].days.join(","), "0,2,4");
  values.set(
    "doit_calendar_events",
    JSON.stringify([{ ...draft.events[0], id: "old" }]),
  );
  values.set("log-2026-12-11", "important journal");
  values.set("tasks-2026-12-11", "important tasks");
  await finishOnboarding(draft);
  assert.equal(JSON.parse(values.get("duit_user")).onboarded, true);
  assert.equal(values.get("doit_user_name"), "Valli");
  assert.equal(JSON.parse(values.get("doit_calendar_events")).length, 2);
  assert.equal(JSON.parse(values.get("duit_habits")).length, 1);
  assert.equal(JSON.parse(values.get("duit_habits"))[0].name, "Workout");
  assert.equal(JSON.parse(values.get("doit_goals")).join(","), "Read,Walk");
  assert.equal(values.get("log-2026-12-11"), "important journal");
  assert.equal(values.get("tasks-2026-12-11"), "important tasks");
  await finishOnboarding(draft);
  assert.equal(
    JSON.parse(values.get("doit_calendar_events")).length,
    2,
    "retry must not duplicate events",
  );
  values.delete("duit_user");
  failWrites = true;
  await assert.rejects(finishOnboarding(draft), /disk full/);
  assert.equal(
    values.has("duit_user"),
    false,
    "failed saves must not mark onboarding complete",
  );
  failWrites = false;
  values.set(ONBOARDING_KEY, "{bad JSON");
  await assert.rejects(loadDraft());
  console.log(
    "PASS: draft restoration, habit schedules, compatibility, existing-data preservation, idempotent completion, and write failures",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
