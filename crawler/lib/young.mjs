// Is a listing sexual and about somebody under 18? (2027-01-01) Read from its title, description and tags. An unclear one counts
// as yes: leaving a listing out costs a listing. It is a word check, so it can miss an odd phrasing; it is not the only guard.
const SEXUAL = /\b(nsfw|sex\w*|erotic\w*|porn\w*|hentai|smut\w*|lewd\w*|incest\w*|fetish\w*|nud(e|es|ity)|naked|orgasm\w*|breeding|seduc\w*|lust\w*|harem|milf|femdom|bdsm|horny|kink\w*|ecchi)\b/i;
const NUM = "(?:[1-9]|1[0-7]|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)";
const YOUNG = [
  new RegExp("\\b" + NUM + "[\\s-]*(?:years?[\\s-]*olds?|y/?o|yrs?[\\s-]*old)\\b", "i"),
  new RegExp("\\b(?:aged?|turn(?:s|ed|ing)?|age\\s*[:=]|age of)\\s*" + NUM + "\\b(?!\\s*(?:\\+|or older|and (?:up|over)|%|of\\b))", "i"),
  /\b\p{Lu}[\p{L}'-]+,?\s*\((?:1[0-7]|[5-9])(?:\)|,)/u,
  /\b(?:loli\w*|shota\w*|under-?\s?age\w*|pre-?teens?|jail-?bait|toddlers?|schoolgirls?|schoolboys?|school girls?|school boys?|teen(?:s|aged?|agers?)?|minors|tweens?|adolescents?|juveniles?)\b/i,
  /\b(?:young|little|small)\s+(?:boys?|girls?|son|daughter)\b/i, /\byoung\s+(?:brother|sister)\b/i,
  // "child" and "kid" are mostly somebody's offspring or a figure of speech: only when the player or a character is one.
  /\b(?:you(?:'re|’re| are|r)|(?:he|she)(?:'s|’s| is)|play(?:ing)? as)\s+(?:an?|the|just an?)\s+(?:[\w-]+,?\s+){0,3}(?:child|kid)\b/i,
  /\b(?:elementary|primary|middle|junior high|high|secondary|grade)[\s-]?school\w*/i, /\b(?:highschool\w*|freshman year of high|[6-9]th[\s-]grade\w*|1[0-2]th[\s-]grade\w*)\b/i,
];
// Said to keep minors out, or about something else: taken away before looking.
// School life with no college or university anywhere near it is taken to be a school for under 18s.
const SCHOOL = /\bschool[\s-]?(?:life|days?|uniforms?|festival|trip|students?|council|clubs?|bus|nurse|kids?|year|romance|setting|harem)\b|\bafter[\s-]school\b|\bclassmates?\b|\bhomeroom\b/i;
// An academy or a headmaster with students, or students paired with teachers, says "school" without the word (2027-01-01).
const ACADEMY = /\b(?:student[\s-]?(?:\/|x|and)?[\s-]?teacher|teacher[\s-]?(?:\/|x|and)?[\s-]?student)s?\b|\b(?:academy|head\s?master|head\s?mistress)\b[\s\S]*\b(?:students?|pupils?)\b|\b(?:students?|pupils?)\b[\s\S]*\b(?:academy|head\s?master|head\s?mistress)\b/i;
const COLLEGE = /\b(?:college|universit\w+|campus|adult school|18\s*\+|(?:over|at least) 18|18 (?:or|and) (?:older|over|up|above))/i;
const FINE = /\b(?:no|not|never|without|non|zero|are no|isn't|aren't)\s+(?:any\s+)?(?:minors?|children|kids?|under-?\s?age\w*|teens?)\b|\bchildhood\b|\b(?:minors?|under-?\s?age\w*)\s+(?:are\s+)?(?:not allowed|prohibited|dni|do not interact)\b|\bminor\s+(?!girls?\b|boys?\b|child|who\b|is\b|and\b)[a-z]+/gi;
export function sexualAndYoung({ title = "", text = "", tags = [], nsfw = false } = {}) {
  const all = [title, text, tags.join(" . ")].join("\n").normalize("NFKC");
  if (!nsfw && !SEXUAL.test(all)) return "";
  const t = all.replace(FINE, " "); for (const re of YOUNG) { const m = re.exec(t); if (m) return m[0]; }
  const m = SCHOOL.exec(t) || ACADEMY.exec(t); return m && !COLLEGE.test(t) ? m[0] : "";
}
