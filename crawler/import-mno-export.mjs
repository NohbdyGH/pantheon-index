// Turns an MNO community export (catalog-full.json, made in a browser on the engine's own page, because its server answers
// only that page) into the snapshot files the mno adapter reads: crawler/snapshots/mno/rec-NNN.json. Only metadata is
// written; the world files stay at user.uploads.dev and the hub fetches them on demand.
//   node crawler/import-mno-export.mjs <catalog-full.json | records.json> [--skip id,id,...] [--cold cold.json] [--out dir]
// --cold (2026-12-12): newer catalog records keep their description in a separate file; a pack carries those as
// cold.json, worldId -> { d: description }, and they fill a blank description.
// Since 2027-01-01 many worlds share one cold page, { items: [[worldId, description, ...], ...] }, and a pack may hold that page
// under the id of any world on it; coldWords reads both shapes.
// A sexual world about somebody under 18 is left out (lib/young.mjs).
// --skip takes the world ids whose file the export could not download (export-info.json failSample, ":world:" entries):
// a listing that points at a deleted file would only fail when opened.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { sexualAndYoung } from "./lib/young.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PER_FILE = 600;
const ORIGIN = "https://perchance.org/mnoengine#explore/";

export function coldWords(colds) {
  const own = new Map(); const paged = new Map(); const say = (m, id, d) => { if (typeof id === "string" && typeof d === "string" && d.trim()) m.set(id, d.trim()); };
  for (const [id, c] of Object.entries(colds || {})) {
    if (!c || typeof c !== "object") continue;
    say(own, id, c.d); if (Array.isArray(c.items)) for (const it of c.items) if (Array.isArray(it)) say(paged, it[0], it[1]);
  }
  return id => own.get(id) || paged.get(id) || "";
}

export function toSnapshotRecord(w, cold = "") {
  const tags = Array.isArray(w.tags) ? w.tags.filter(t => typeof t === "string" && t.trim()).map(t => t.trim()) : [];
  return {
    id: "mno:scenario:" + w.worldId, k: "scenario", src: "mno",
    n: String(w.title || "").trim(), b: String(w.description || "").trim() || cold || null, t: tags,
    c: typeof w.coverUrl === "string" && w.coverUrl ? w.coverUrl : null,
    nsfw: w.nsfw === true, o: ORIGIN + w.worldId,
    p: { tr: "plain", u: w.jsonUrl, f: "mno" }, caps: { s: "index", i: true, o: true },
    tok: null, ts: Math.round(Number(w.updatedAt || w.createdAt || 0) / 1000), lb: false,
    cr: String(w.authorName || "").trim(),
  };
}

export function convertCatalog(catalog, skip = new Set(), colds = {}) {
  const all = Array.isArray(catalog) ? catalog : catalog && Array.isArray(catalog.all) ? catalog.all : null;
  if (!all) throw new Error("catalog-full.json has no .all array");
  const out = []; const dropped = []; const cold = coldWords(colds);
  for (const w of all) {
    const id = w && typeof w.worldId === "string" ? w.worldId : "";
    if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) { dropped.push({ id, why: "bad id" }); continue; }
    if (skip.has(id)) { dropped.push({ id, why: "world file missing on the host" }); continue; }
    if (w.status !== "published" || w.hiddenAt) { dropped.push({ id, why: "not published" }); continue; }
    if (typeof w.jsonUrl !== "string" || !/^https:\/\/user\.uploads\.dev\/file\/[0-9a-f]{32}\.gz$/.test(w.jsonUrl)) { dropped.push({ id, why: "no world file url" }); continue; }
    const rec = toSnapshotRecord(w, cold(id)); const young = sexualAndYoung({ title: rec.n, text: rec.b || "", tags: rec.t, nsfw: rec.nsfw });
    if (young) { dropped.push({ id, why: "sexual, and somebody in it is or may be under 18", said: young }); continue; }
    out.push(rec);
  }
  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { records: out, dropped };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); const file = args[0];
  if (!file) { console.error("usage: node crawler/import-mno-export.mjs <catalog-full.json> [--skip id,id] [--out dir]"); process.exit(2); }
  const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] || "" : ""; };
  const skip = new Set(opt("--skip").split(",").map(s => s.trim()).filter(Boolean));
  const outDir = opt("--out") || path.join(HERE, "snapshots", "mno");
  const coldFile = opt("--cold"); const colds = coldFile ? JSON.parse(fs.readFileSync(coldFile, "utf8")) : {};
  const { records, dropped } = convertCatalog(JSON.parse(fs.readFileSync(file, "utf8")), skip, colds);
  fs.mkdirSync(outDir, { recursive: true });
  const old = fs.readdirSync(outDir).filter(f => /^rec-\d{3}\.json$/.test(f));
  const files = [];
  for (let i = 0; i * PER_FILE < records.length; i++) files.push(["rec-" + String(i).padStart(3, "0") + ".json", records.slice(i * PER_FILE, (i + 1) * PER_FILE)]);
  for (const [name, arr] of files) fs.writeFileSync(path.join(outDir, name), JSON.stringify(arr) + "\n");
  const stale = old.filter(f => !files.some(([n]) => n === f));
  console.log(`${records.length} worlds into ${files.length} files in ${outDir}; ${dropped.length} left out` + (stale.length ? `; stale files no longer written: ${stale.join(", ")}` : ""));
  for (const d of dropped) console.log("  left out " + d.id + ": " + d.why);
}
