import fs from "node:fs/promises";
import assert from "node:assert/strict";
const text = await fs.readFile(".env.local", "utf8");
const env = Object.fromEntries(
  text
    .split(/\r?\n/)
    .filter((line) => line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1).trim()];
    }),
);
const url = env.EXPO_PUBLIC_SUPABASE_URL,
  key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
assert.ok(url && key, "Configure .env.local first");
for (const table of [
  "journal_versions",
  "journal_latest",
  "event_versions",
  "event_latest",
  "app_state_versions",
]) {
  const response = await fetch(`${url}/rest/v1/${table}?select=id&limit=1`, {
    headers: { apikey: key },
  });
  assert.ok(
    [401, 403].includes(response.status),
    `Anonymous access to ${table} should be denied; got ${response.status}`,
  );
}
const storage = await fetch(`${url}/storage/v1/object/list/journal-photos`, {
  method: "POST",
  headers: { apikey: key, "Content-Type": "application/json" },
  body: JSON.stringify({ prefix: "", limit: 1 }),
});
const body = await storage.json();
assert.ok(
  !storage.ok || (Array.isArray(body) && body.length === 0),
  "Anonymous file listing exposed photos",
);
console.log(
  "PASS: project reachable; anonymous access to journal, event, app-state tables and private photo listing is blocked.",
);
