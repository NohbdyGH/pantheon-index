import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { crawl, meta, stripHtml, fileUrlFromImage } from "../crawler/adapters/aicharactercards.mjs";
import { createFetcher } from "../crawler/lib/fetch.mjs"; import { fakeFetch } from "./helpers/fake-fetch.mjs"; import { buildPngWithText } from "./helpers/png.mjs"; import { validateRecord } from "../crawler/lib/record.mjs";
const page = JSON.parse(fs.readFileSync("fixtures/aicc-cards.json", "utf8")); const card = JSON.parse(fs.readFileSync("fixtures/card-v2.json", "utf8"));
const png = buildPngWithText([["chara", Buffer.from(JSON.stringify(card)).toString("base64")]]);
test("helpers", () => { assert.equal(stripHtml("<p>This &amp; that</p>"), "This & that"); assert.equal(fileUrlFromImage("/uploads/x/a-opt.webp"), meta.host + "/uploads/x/a.png"); assert.equal(fileUrlFromImage("/uploads/x/a.jpg"), null); assert.equal(fileUrlFromImage(null), null); });
test("crawl: pages until total; derived PNG verified once → import-capable records; tags flattened; html stripped; no image → link-only", async () => {
  const f = createFetcher({ minIntervalMs: 0, retries: 0, fetchImpl: fakeFetch([{ match: meta.lore, body: { data: [], pagination: { total: 0 } } }, { match: meta.api + "?page=1", body: page }, { match: meta.api + "?page=2", body: { data: [], pagination: { total: 3 } } }, { match: meta.host + "/uploads/character_cards/59990/pipabeth-x-reader.png", body: png }]) });
  const { records, errors } = await crawl(f, { ts: 3 }); assert.equal(errors.length, 0); assert.equal(records.length, 3);
  const a = records.find(r => r.id.endsWith(":2369")); assert.equal(a.b, "This roleplay features & demigods."); assert.deepEqual(a.t, ["love"]); assert.equal(a.p.f, "ccv2png"); assert.equal(a.p.tr, "plain"); assert.equal(a.caps.i, true); assert.equal(a.c, meta.host + "/uploads/character_cards/59990/pipabeth-x-reader-opt.webp"); assert.equal(a.o, "https://aicharactercards.com/cards/2369"); assert.equal(a.tok, 1900);
  const b = records.find(r => r.id.endsWith(":2304")); assert.equal(b.nsfw, true); assert.equal(b.b, "A rugged mercenary."); assert.deepEqual(b.t, ["adventure/rpg", "fantasy"]);
  const c = records.find(r => r.id.endsWith(":9")); assert.equal(c.p.u, null); assert.equal(c.caps.i, false); assert.equal(c.c, null);
  for (const r of records) assert.equal(validateRecord(r).ok, true, r.id);
});
test("crawl: when the derived PNG carries no card, every record is link-only", async () => {
  const f = createFetcher({ minIntervalMs: 0, retries: 0, fetchImpl: fakeFetch([{ match: meta.lore, body: { data: [], pagination: { total: 0 } } }, { match: meta.api + "?page=1", body: page }, { match: meta.host + "/uploads/", body: buildPngWithText([]) }]) });
  const { records } = await crawl(f, { ts: 3 }); assert.ok(records.every(r => r.caps.i === false && r.p.u === null));
});

const lb = (id, over = {}) => ({ id, title: "Book " + id, description: "<p>All about it.</p>", excerpt: "", imageUrl: "/uploads/lorebooks/1/a-cover.webp", author: "ada", isNsfw: false, status: "published", entryCount: 4, tokenCount: 90, createdAt: "2026-12-26T22:33:51.589Z", tags: [{ id: 1, name: "History" }], ...over });
const loreRun = (pages, previous = []) => { const impl = fakeFetch([...pages.map(([skip, body]) => ({ match: `${meta.lore}?limit=50&skip=${skip}`, body })), { match: meta.api, body: { data: [], pagination: { total: 0 } } }]); return crawl(createFetcher({ minIntervalMs: 0, retries: 0, fetchImpl: impl }), { ts: 3, previous }).then(r => ({ ...r, impl })); };
test("lorebooks: read by skip to the end; opened by the visitor through the proxy; the crawl never asks for a download", async () => {
  const r = await loreRun([[0, { data: [lb(1)], pagination: { total: 51 } }], [50, { data: [lb(2, { author: "anonymous", createdAt: null })], pagination: { total: 51 } }]], [{ id: "aicharactercards:lorebook:9", k: "lorebook" }, { id: "aicharactercards:character:9", k: "character" }]);
  assert.deepEqual(r.errors, []); assert.deepEqual(r.records.map(x => x.id), ["aicharactercards:lorebook:1", "aicharactercards:lorebook:2"]);
  const a = r.records[0]; assert.equal(validateRecord(a).ok, true); assert.deepEqual(a.p, { tr: "super", u: meta.lore + "/1/download", f: "stwi" }); assert.equal(a.b, "All about it."); assert.equal(a.cr, "ada"); assert.equal(a.tok, 90); assert.deepEqual(a.t, ["history"]); assert.equal(a.ts, 1798324431);
  assert.equal("cr" in r.records[1], false); assert.equal(r.records[1].ts, 3);
  assert.equal(r.impl.calls.some(c => c.url.includes("/download")), false); assert.deepEqual(r.retire, ["aicharactercards:lorebook:9"], "a character is never retired by the lorebook list");
});
test("lorebooks: empty, unpublished and sexual-about-the-young ones are left out; a broken list retires nothing", async () => {
  const r = await loreRun([[0, { data: [lb(1, { entryCount: 0 }), lb(2, { status: "draft" }), lb(3, { description: "Erotic tales of a high school." }), lb(4)], pagination: { total: 4 } }]]); assert.deepEqual(r.records.map(x => x.id), ["aicharactercards:lorebook:4"]);
  const bad = await loreRun([[0, { data: null }]], [{ id: "aicharactercards:lorebook:4", k: "lorebook" }]); assert.equal(bad.errors.length, 1); assert.deepEqual(bad.retire, []);
});
