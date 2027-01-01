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
test("descriptions kept in a shared page of many worlds are found by world id, whoever's entry the page came with (2027-01-01)", () => {
  const page = { v: 1, items: [["p2", " Second of the page. ", "", "", "", "", "", 0, 7], ["p1", "First of the page.", "", "", "", "", "", 0, 8], ["p3", ""], "junk", null] };
  const colds = { p1: page, c1: { v: 1, d: "Its own file." } };
  const { records } = convertCatalog(["p1", "p2", "p3", "c1"].map(worldId => w({ worldId, description: "" })), new Set(), colds);
  assert.deepEqual(Object.fromEntries(records.map(r => [r.id.slice(13), r.b])), { c1: "Its own file.", p1: "First of the page.", p2: "Second of the page.", p3: null });
});
test("a sexual world about somebody under 18 is left out, and grown or harmless ones stay (2027-01-01)", () => {
  const why = extra => { const { dropped } = convertCatalog([w(extra)]); return dropped.length ? dropped[0].why : ""; };
  const out = "sexual, and somebody in it is or may be under 18";
  for (const description of ["You are a 16 year old.", "She is sixteen years old.", "Aged 15, he moves in.", "You, a young boy, spend the summer at home.", "Two high school students.", "An underage heir.", "A schoolgirl's diary.", "Ada (17) runs the inn.", "Your teenage neighbour.", "You are a small, shy child.", "You're just an ordinary kid.", "School life with your classmates."])
    assert.equal(why({ nsfw: true, description }), out, description);
  assert.equal(why({ nsfw: true, tags: ["loli"] }), out); assert.equal(why({ nsfw: true, title: "Middle School Days" }), out);
  assert.equal(why({ nsfw: false, tags: ["erotica"], description: "A 16-year-old." }), out, "the words decide too, not only the author's mark");
  assert.equal(why({ nsfw: true, description: "", worldId: "pg" }), "");
  for (const description of ["Everyone is 18 or older.", "All characters are 18+. No minors.", "She is 24 years old.", "A war 16 years ago.", "A college student.", "A kingdom 15 miles wide.", "Marry and raise a child of your own.", "The gods' cursed child returns.", "It is child's play.", "College life with your classmates.", "An evil little sister.", "An old-school dungeon crawl."])
    assert.equal(why({ nsfw: true, description }), "", description);
  assert.equal(why({ nsfw: false, description: "A 16-year-old knight's first quest." }), "", "a young hero in a world with nothing sexual stays");
});
