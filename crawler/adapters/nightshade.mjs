// NightshadeRPG's shared books (2027-01-01): the generator keeps one public catalog file and its notes call reading it public. Each
// entry names the book's own file, its size and its sha256. Somebody else's work: Pantheon keeps no copy:
// the plugin reads a book from its own address when somebody opens it (format "nsbook"). It is read here only to check who is in it. A book that leaves the catalog leaves the list the
// same night. Nothing here ever throws.
import { createHash } from "node:crypto";
import { makeRecord, RecordError } from "../lib/record.mjs";
import { sexualAndYoung } from "../lib/young.mjs";

export const CATALOG_URL = "https://editable.uploads.dev/file/nightshaderpg-database-alpha/_catalog";
export const meta = { id: "nightshade", label: "NightshadeRPG", kinds: ["scenario"], status: "live", transport: "crawler", caps: { s: "index", i: true, o: true } };
const ORIGIN = "https://perchance.org/nightshaderpg#database"; // the site has no link to one book
const FILE = /^https:\/\/user\.uploads\.dev\/file\/[0-9a-f]{32}\.[a-z0-9]{1,8}$/, SHA = /^[0-9a-f]{64}$/, ID = /^[A-Za-z0-9_-]{1,120}$/;
const MOST_BOOKS = 500, MOST_BYTES = 5 * 1024 * 1024;
const msg = e => String((e && e.message) || e);
const plain = v => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = v => (typeof v === "string" ? v.trim() : "");
const isAdult = e => e.nsfw === true || (str(e.rating) !== "" && str(e.rating) !== "closed") || !["", "off"].includes(str(e.explicitCeiling));

// Why an entry may not be listed, or "". An 18+ book needs a stated adult age for everybody in it.
function keepOut(e, book, nsfw) {
  // The listing and the whole book are read apart, so a stray "campus" deep in a book does not clear what its listing says.
  const title = str(e.title), tags = Array.isArray(e.tags) ? e.tags.map(String) : [];
  const texts = [[str(e.description), str(book.premise)].join("\n"), ...(nsfw ? [JSON.stringify(book)] : [])];
  if (texts.some(text => sexualAndYoung({ title, text, tags, nsfw }))) return "may be about somebody under 18";
  if (!nsfw) return "";
  const cast = Array.isArray(book.cast) ? book.cast : [];
  return cast.length && cast.every(c => plain(c) && Number.isInteger(c.age) && c.age >= 18) ? "" : "18+ with no stated adult age for everybody in it";
}

async function readBook(fetcher, e) {
  if (!FILE.test(str(e.url)) || !SHA.test(str(e.hash)) || !Number.isInteger(e.bytes) || e.bytes < 2 || e.bytes > MOST_BYTES) return { error: "bad catalog entry" };
  let b; try { b = (await fetcher.bytes(e.url)).body; } catch (err) { return { error: msg(err) }; }
  if (b.length !== e.bytes || createHash("sha256").update(b).digest("hex") !== e.hash) return { error: "the file is not the one the catalog names" };
  try { const book = JSON.parse(Buffer.from(b).toString("utf8")); return plain(book) ? { book } : { error: "not a book" }; } catch { return { error: "not JSON" }; }
}

export async function crawl(fetcher, { ts, log = () => {}, previous = [] } = {}) {
  const errors = [], records = []; let cat;
  try { cat = (await fetcher.json(CATALOG_URL)).body; } catch (e) { return { records, errors: [{ message: "catalog: " + msg(e) }], retire: [] }; }
  if (!plain(cat) || cat.schema !== "nsrpg-db/1" || !Array.isArray(cat.books)) return { records, errors: [{ message: "catalog: not the shape this reads" }], retire: [] };
  const idOf = id => `${meta.id}:scenario:${id}`; const keep = new Set(); let out = 0;
  if (cat.books.length > MOST_BOOKS) errors.push({ message: `${cat.books.length} books, only the first ${MOST_BOOKS} are read` });
  for (const [i, e] of cat.books.entries()) {
    if (!plain(e) || !ID.test(str(e.id)) || keep.has(idOf(e.id))) { errors.push({ message: "bad or repeated book id" }); continue; }
    const id = idOf(e.id); keep.add(id); if (i >= MOST_BOOKS) continue;
    const got = await readBook(fetcher, e); if (got.error) { errors.push({ message: e.id + ": " + got.error }); continue; }
    const nsfw = isAdult(e); const why = keepOut(e, got.book, nsfw);
    if (why) { keep.delete(id); out++; log(`${meta.id}: ${e.id} left out, ${why}`); continue; }
    try {
      records.push(makeRecord({
        src: meta.id, k: "scenario", nid: e.id, n: str(e.title), b: str(e.description), t: [str(e.genre), ...str(e.subgenre).split(/[,/]/), ...(Array.isArray(e.tags) ? e.tags : [])], c: str(e.cover) || null, nsfw,
        o: ORIGIN, p: { tr: "plain", u: e.url, f: "nsbook" }, caps: meta.caps, ts: Number.isFinite(e.updatedAt) ? Math.floor(e.updatedAt / 1000) : ts, cr: str(e.author),
      }));
    } catch (err) { if (!(err instanceof RecordError)) throw err; errors.push({ message: e.id + ": " + err.message }); }
  }
  // Out now, not weeks later: what the catalog no longer has, and what was left out above.
  const retire = [...new Set([...(previous || []).map(r => r.id), ...cat.books.filter(e => plain(e) && ID.test(str(e.id))).map(e => idOf(e.id))])].filter(id => !keep.has(id));
  log(`${meta.id}: ${records.length} books, ${out} left out, ${errors.length} errors`);
  return { records, errors, retire };
}
