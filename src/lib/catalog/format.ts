/**
 * Display-only formatting for the public catalog. Product data in the
 * database is never changed — names are re-cased at render time.
 */

/** Words that stay upper-case (electrical / product codes). */
const KEEP_UPPER = new Set([
  "USB", "LED", "TV", "AC", "DC", "MCB", "RCD", "RCBO", "ELCB", "MCCB",
  "UK", "EU", "US", "PVC", "IP", "SPD", "HDMI", "LAN", "PIR", "CCTV",
  "UPS", "ATS", "DB", "SP", "DP", "TP", "TPN", "SPN", "CAT", "RGB",
  "UV", "PC", "ABS", "TRONIC",
]);

/** Short joining words that read lower-case mid-title. */
const SMALL = new Set([
  "a", "an", "and", "or", "for", "with", "of", "the", "in", "on", "to",
  "by", "at", "per", "w/",
]);

function caseWord(word: string, first: boolean): string {
  if (!word) return word;
  if (/\d/.test(word)) return word; // 16A, 5118-BK, 2X
  const upper = word.toUpperCase();
  if (KEEP_UPPER.has(upper)) return upper;
  const lower = word.toLowerCase();
  if (!first && SMALL.has(lower)) return lower;
  if (word.length <= 2) return upper; // colour / size codes: BK, WH, GY
  return word
    .split("-")
    .map((part) =>
      part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : part,
    )
    .join("-");
}

/**
 * "1 GANG INTERMEDIATE SWITCH 16A BK" → "1 Gang Intermediate Switch 16A BK".
 * Names that are already mixed-case are returned untouched.
 */
export function titleCase(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "");
  if (!letters) return name;
  const upperShare = letters.replace(/[^A-Z]/g, "").length / letters.length;
  if (upperShare < 0.8) return name;

  let first = true;
  return name
    .split(/(\s+)/)
    .map((token) => {
      if (/^\s+$/.test(token)) return token;
      // Keep surrounding punctuation, e.g. "(BLACK)" or "SWITCH,"
      const m = token.match(/^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/);
      if (!m) return token;
      const [, lead, core, trail] = m;
      const out = lead + caseWord(core, first) + trail;
      if (core) first = false;
      return out;
    })
    .join("");
}

export function formatAmount(n: number): string {
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
}
