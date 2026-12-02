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
  // "2GANG" / "3PIN" / "1USB" → "2 Gang" / "3 Pin" / "1 USB"
  const glued = word.match(/^(\d+)([A-Za-z]{3,})$/);
  if (glued) return `${glued[1]} ${caseWord(glued[2], false)}`;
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

/** Colour codes used as SKU / name suffixes. */
const COLOURS: Record<string, string> = {
  BK: "Black",
  WH: "White",
  GO: "Gold",
  GY: "Grey",
  SV: "Silver",
};

/**
 * Split a raw product name into a card title plus the spec facts printed on
 * their own line: "1 GANG INTERMEDIATE SWITCH 16A BK" →
 * { title: "1 Gang Intermediate Switch", rating: "16A", colour: "Black" }.
 * Display only — nothing is removed from the stored data; the rating and
 * colour are shown next to the title instead of inside it.
 */
export function splitProductName(
  name: string,
  sku?: string,
): { title: string; rating: string | null; colour: string | null } {
  const skuCode = sku?.split("-").pop()?.toUpperCase() ?? "";
  let colour: string | null = COLOURS[skuCode] ?? null;

  const words = name.trim().split(/\s+/);
  // Trailing colour codes ("... 16A WH BK"): drop them from the title.
  let dropped = 0;
  while (words.length > 1 && dropped < 2) {
    const code = words[words.length - 1].toUpperCase();
    if (!COLOURS[code]) break;
    colour = colour ?? COLOURS[code];
    words.pop();
    dropped++;
  }

  // A standalone rating at either end ("16A", "500W") moves to the spec line.
  const isRating = (w: string) => /^\d+(\.\d+)?[AW]$/i.test(w);
  let rating: string | null = null;
  if (words.length > 2 && isRating(words[words.length - 1])) {
    rating = words.pop()!.toUpperCase();
  } else if (words.length > 2 && isRating(words[0])) {
    rating = words.shift()!.toUpperCase();
  }

  const title = titleCase(words.join(" ").replace(/[,\s]+$/, ""));
  return { title, rating, colour };
}

export function formatAmount(n: number): string {
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
}
