import test from "node:test"; import assert from "node:assert/strict"; import { createHash } from "node:crypto";
import { crawl, meta, CATALOG_URL } from "../crawler/adapters/nightshade.mjs";
import { createFetcher } from "../crawler/lib/fetch.mjs"; import { validateRecord } from "../crawler/lib/record.mjs";
import { fakeFetch } from "./helpers/fake-fetch.mjs";

const book = (over = {}) => ({ format: "fatebound-book", version: 1, title: "T", premise: "A quiet harbour town.", lore: [], cast: [{ name: "Ada", age: 30 }], chapters: [], ...over });
let n = 0;
const entry = (id, b = book(), over = {}) => {
  const bytes = new TextEncoder().encode(JSON.stringify(b)); const url = "https://user.uploads.dev/file/" + String(++n).padStart(32, "0") + ".txt";
  return { e: { id, title: "Title " + id, genre: "Epic Fantasy", subgenre: "Dungeon Crawl", tags: ["ruins"], rating: "closed", explicitCeiling: "off", nsfw: false, author: "ada", cover: "https://user.uploads.dev/file/c.jpg", url, bytes: bytes.length, hash: createHash("sha256").update(bytes).digest("hex"), description: "About " + id, updatedAt: 1798789266000, ...over }, route: { match: url, kind: "bytes", body: bytes } };
};
const run = (items, { catalog = {}, previous = [], drop = [] } = {}) => {
  const impl = fakeFetch([{ match: CATALOG_URL, body: { schema: "nsrpg-db/1", version: 2, deletions: [], books: items.map(x => x.e), ...catalog } }, ...items.filter(x => !drop.includes(x.e.id)).map(x => x.route)]);
  return crawl(createFetcher({ fetchImpl: impl, minIntervalMs: 0, retries: 0, backoffMs: 0 }), { ts: 1, previous });
};
const ids = r => r.records.map(x => x.id.split(":")[2]);
const was = id => ({ id: `nightshade:scenario:${id}` });

test("a book is listed as a scenario that opens from its author's own file, and its text is not copied", async () => {
  const r = await run([entry("book-a")]); assert.deepEqual(r.errors, []); const rec = r.records[0];
  assert.deepEqual(validateRecord(rec), { ok: true, errors: [] });
  assert.equal(rec.id, "nightshade:scenario:book-a"); assert.equal(rec.n, "Title book-a"); assert.equal(rec.b, "About book-a"); assert.equal(rec.cr, "ada"); assert.equal(rec.nsfw, false);
  assert.deepEqual(rec.t, ["epic fantasy", "dungeon crawl", "ruins"]); assert.equal(rec.o, "https://perchance.org/nightshaderpg#database"); assert.equal(rec.ts, 1798789266, "seconds, not milliseconds");
  assert.equal(rec.p.tr, "plain"); assert.match(rec.p.u, /^https:\/\/user\.uploads\.dev\/file\//); assert.equal(rec.p.f, "nsbook"); assert.equal(rec.caps.i, true); assert.equal(meta.caps.i, true); assert.equal(JSON.stringify(rec).includes("quiet harbour"), false);
  assert.equal("cr" in (await run([entry("x", book(), { author: "" })])).records[0], false, "no author, no credit line");
});

test("the strictest of the three adult marks decides", async () => {
  for (const over of [{ nsfw: true }, { rating: "adult" }, { explicitCeiling: "graphic" }]) assert.equal((await run([entry("b", book(), over)])).records[0].nsfw, true, JSON.stringify(over));
});

test("an 18+ book is listed only when everybody in it has a stated adult age and nothing in it says school", async () => {
  const adult = { nsfw: true }; const gone = async b => { const r = await run([entry("b", b, adult)]); assert.deepEqual(r.errors, []); assert.deepEqual(r.retire, ["nightshade:scenario:b"]); return r.records.length === 0; };
  assert.ok(await gone(book({ cast: [{ name: "A", age: 17 }] }))); assert.ok(await gone(book({ cast: [{ name: "A", age: 30 }, { name: "B", age: "Player-defined" }] }))); assert.ok(await gone(book({ cast: [{ name: "A" }] })));
  assert.ok(await gone(book({ cast: [] })), "nobody listed, so nobody's age is known");
  assert.ok(await gone(book({ premise: "Students at Example Academy.", cast: [{ name: "A", age: 25 }] })), "read from the book, not only the listing");
  const campus = book({ worldRules: ["Parts of the campus are closed."] });
  assert.equal((await run([entry("b", campus, { nsfw: true, description: "Students at Example Academy." })])).records.length, 0, "a stray word in the book does not clear its listing");
  assert.equal((await run([entry("b", book(), adult)])).records.length, 1);
  assert.equal((await run([entry("b", book({ cast: [{ name: "A", age: 12 }] }))])).records.length, 1, "a young hero in a book with nothing sexual stays");
});

test("a changed, unreadable or missing book is an error, and what was listed before is kept", async () => {
  const bad = entry("bad", book(), { hash: "0".repeat(64) }), lost = entry("lost"), ok = entry("ok");
  const r = await run([bad, lost, ok], { drop: ["lost"], previous: [was("bad"), was("lost")] });
  assert.deepEqual(ids(r), ["ok"]); assert.equal(r.errors.length, 2); assert.deepEqual(r.retire, []);
});

test("a book its author deleted goes the same night", async () => {
  const r = await run([entry("ok")], { catalog: { deletions: ["gone"] }, previous: [was("ok"), was("gone"), was("missing")] });
  assert.deepEqual(r.retire.sort(), ["nightshade:scenario:gone", "nightshade:scenario:missing"]);
});

test("a catalog that cannot be read, or has another shape, lists nothing and retires nothing", async () => {
  for (const catalog of [{ books: null }, { schema: "other/1" }]) { const r = await run([], { catalog, previous: [was("a")] }); assert.equal(r.records.length, 0); assert.equal(r.errors.length, 1); assert.deepEqual(r.retire, []); }
});

test("only the public upload host is read", async () => {
  const r = await run([entry("a", book(), { url: "https://example.com/x.json" })]); assert.equal(r.records.length, 0); assert.equal(r.errors.length, 1);
});
