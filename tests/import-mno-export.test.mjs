// The converter from an MNO community export to the adapter's snapshot (2026-12-03).
import test from "node:test"; import assert from "node:assert/strict";
import { convertCatalog, toSnapshotRecord } from "../crawler/import-mno-export.mjs";
const w = (extra = {}) => ({ worldId: "abc123-w-1", title: " Glass Harbour ", description: "A port city.", tags: ["port", " sea ", ""], coverUrl: "https://user.uploads.dev/file/0123.webp", jsonUrl: "https://user.uploads.dev/file/0123456789abcdef0123456789abcdef.gz", nsfw: false, updatedAt: 1795620941123, authorName: "Ivo", status: "published", hiddenAt: 0, ...extra });
test("a catalog record becomes the adapter's pointer record", () => {
  assert.deepEqual(toSnapshotRecord(w()), { id: "mno:scenario:abc123-w-1", k: "scenario", src: "mno", n: "Glass Harbour", b: "A port city.", t: ["port", "sea"], c: "https://user.uploads.dev/file/0123.webp", nsfw: false, o: "https://perchance.org/mnoengine#explore/abc123-w-1", p: { tr: "plain", u: "https://user.uploads.dev/file/0123456789abcdef0123456789abcdef.gz", f: "mno" }, caps: { s: "index", i: true, o: true }, tok: null, ts: 1795620941, lb: false, cr: "Ivo" });
  assert.equal(toSnapshotRecord(w({ description: "" })).b, null); assert.equal(toSnapshotRecord(w({ coverUrl: "" })).c, null); assert.equal(toSnapshotRecord(w({ nsfw: true })).nsfw, true);
});
test("missing world files, hidden worlds, bad ids and bad urls are left out, and say why", () => {
  const { records, dropped } = convertCatalog({ all: [w(), w({ worldId: "gone" }), w({ worldId: "hid", hiddenAt: 5 }), w({ worldId: "bad id" }), w({ worldId: "nourl", jsonUrl: "https://evil.example/x.gz" })] }, new Set(["gone"]));
  assert.deepEqual(records.map(r => r.id), ["mno:scenario:abc123-w-1"]);
  assert.deepEqual(dropped.map(d => d.why), ["world file missing on the host", "not published", "bad id", "no world file url"]);
  assert.throws(() => convertCatalog({}), /no \.all array/);
});
test("a pack's cold file fills a blank description, and never replaces one the record has (2026-12-12)", () => {
  const { records } = convertCatalog([w({ worldId: "c1", description: "" }), w({ worldId: "c2", description: "Own words." })], new Set(), { c1: { v: 1, d: " From the cold file. " }, c2: { v: 1, d: "Ignored." } });
  assert.deepEqual(records.map(r => r.b), ["From the cold file.", "Own words."]);
  assert.equal(convertCatalog([w({ worldId: "c3", description: "" })]).records[0].b, null);
});
