import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createWriteStream } from "node:fs";
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key)
  throw Error(
    "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in this server-only shell. Never use an EXPO_PUBLIC_ secret key.",
  );
const destination = path.resolve(
  process.argv[2] ??
    path.join(".backups", new Date().toISOString().replaceAll(":", "-")),
);
await fs.mkdir(destination, { recursive: true });
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const manifest = {
  version: 1,
  project: url,
  exportedAt: new Date().toISOString(),
  files: [],
  photos: [],
};
const digest = async (file) =>
  createHash("sha256")
    .update(await fs.readFile(file))
    .digest("hex");
for (const table of [
  "journal_versions",
  "event_versions",
  "app_state_versions",
]) {
  const records = [];
  for (let offset = 0; ; offset += 1000) {
    const response = await fetch(
      `${url}/rest/v1/${table}?select=*&order=owner_id.asc,id.asc`,
      { headers: { ...headers, Range: `${offset}-${offset + 999}` } },
    );
    if (!response.ok)
      throw Error(`Database export failed for ${table}: ${response.status}`);
    const rows = await response.json();
    records.push(...rows);
    if (rows.length < 1000) break;
  }
  const name = `${table}.json`;
  await fs.writeFile(path.join(destination, name), JSON.stringify(records));
  manifest.files.push({
    name,
    sha256: await digest(path.join(destination, name)),
    records: records.length,
  });
}
async function downloadFolder(prefix = "") {
  for (let offset = 0; ; offset += 1000) {
    const response = await fetch(
      `${url}/storage/v1/object/list/journal-photos`,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          prefix,
          limit: 1000,
          offset,
          sortBy: { column: "name", order: "asc" },
        }),
      },
    );
    if (!response.ok) throw Error(`Photo listing failed: ${response.status}`);
    const objects = await response.json();
    for (const object of objects) {
      const name = prefix ? `${prefix}/${object.name}` : object.name;
      if (!object.id) {
        await downloadFolder(name);
        continue;
      }
      const parts = name.split("/");
      if (
        parts.some(
          (part) =>
            !part ||
            part === "." ||
            part === ".." ||
            part.includes("\\") ||
            part.includes(":"),
        )
      )
        throw Error("Unsafe storage path");
      const relative = path.join("photos", ...parts),
        target = path.resolve(destination, relative);
      if (!target.startsWith(destination + path.sep))
        throw Error("Backup path outside destination");
      await fs.mkdir(path.dirname(target), { recursive: true });
      const file = await fetch(
        `${url}/storage/v1/object/journal-photos/${parts.map(encodeURIComponent).join("/")}`,
        { headers },
      );
      if (!file.ok || !file.body)
        throw Error(`Photo download failed: ${file.status}`);
      await pipeline(Readable.fromWeb(file.body), createWriteStream(target));
      manifest.photos.push({
        object: name,
        file: relative,
        sha256: await digest(target),
      });
    }
    if (objects.length < 1000) break;
  }
}
await downloadFolder();
const photoNames = new Set(manifest.photos.map((photo) => photo.object));
const journals = JSON.parse(
  await fs.readFile(path.join(destination, "journal_versions.json"), "utf8"),
);
for (const row of journals)
  for (const photo of row.payload.photos ?? [])
    if (
      !photoNames.has(photo.remotePath ?? `${row.owner_id}/${photo.fileName}`)
    )
      throw Error(
        "A journal references a missing photo; this backup is incomplete.",
      );
await fs.writeFile(
  path.join(destination, "manifest.json"),
  JSON.stringify(manifest, null, 2),
);
console.log(
  `Completed backup: ${destination}. Store this directory on an independent encrypted drive or backup service.`,
);
