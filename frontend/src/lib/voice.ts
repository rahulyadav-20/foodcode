import { canAdd, MAX_QTY, type Choice } from "@/lib/site/cart";
import type { Catalog, Dish, Feast } from "@/lib/site/types";

/*
 * Turns what a cashier says ("do chicken fried rice aur ek half veg
 * manchurian") into dishes for the bill. The browser does the listening; this
 * file only reads the words, so it can be tested without a microphone.
 *
 * It never adds anything by itself: the cashier sees what was understood and
 * presses Add. A dish that could be one of several is shown with its options.
 */

export type VoiceOption = { choice: Choice; name: string; detail: string; score: number };
export type VoiceLine = {
  /** The words this line came from. */
  said: string;
  qty: number;
  /** Best first. */
  options: VoiceOption[];
  /** False when another option was nearly as good, so the cashier should look. */
  sure: boolean;
};
export type VoiceResult = {
  lines: VoiceLine[];
  /** Words that matched no dish. */
  unheard: string[];
  /** Dishes that were understood but are sold out. */
  soldOut: string[];
};

// ------------------------------------------------------------------ writing

const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh",
  ष: "sh", स: "s", ह: "h",
};
const NUKTA: Record<string, string> = { ज: "z", फ: "f", ड: "r", ढ: "rh", क: "q", ख: "kh", ग: "g" };
const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e",
};
const MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};
const SIGNS: Record<string, string> = { "ं": "n", "ँ": "n", "ः": "h" };
const VIRAMA = "्";
const NUKTA_SIGN = "़";

const isDevanagari = (char: string | undefined) => !!char && char >= "ऀ" && char <= "ॿ";

/** Hindi in Devanagari letters, written in English letters, as it sounds. */
export function romanize(text: string): string {
  const chars = [...text.normalize("NFC")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]!;
    if (char >= "०" && char <= "९") out += String(char.charCodeAt(0) - "०".charCodeAt(0));
    else if (CONSONANTS[char]) {
      let sound = CONSONANTS[char];
      if (chars[i + 1] === NUKTA_SIGN) {
        sound = NUKTA[char] ?? sound;
        i += 1;
      }
      out += sound;
      const next = chars[i + 1];
      if (next && MATRAS[next]) {
        out += MATRAS[next];
        i += 1;
      } else if (next === VIRAMA) {
        i += 1;
      } else if (isDevanagari(next) && !SIGNS[next ?? ""]) {
        // The letter's own "a", kept inside a word and dropped at its end.
        out += "a";
      }
    } else if (VOWELS[char]) out += VOWELS[char];
    else if (SIGNS[char]) out += SIGNS[char];
    else if (char === VIRAMA || char === NUKTA_SIGN) continue;
    else out += char;
  }
  return out;
}

// ------------------------------------------------------------------ words

/** Spellings that mean the same dish word, so the menu may use any of them. */
const SAME: Record<string, string> = {
  szechuan: "schezwan", szechwan: "schezwan", sezwan: "schezwan", shezwan: "schezwan", schezuan: "schezwan",
  sichuan: "schezwan", sechuan: "schezwan", szechuwan: "schezwan", chezwan: "schezwan", schezwan: "schezwan",
  chilli: "chilly", chili: "chilly", chille: "chilly",
  triple: "tripple", tripal: "tripple", tripel: "tripple",
  manchuriyan: "manchurian", manchurion: "manchurian",
  soybean: "soyabin", soyabean: "soyabin", soyabeen: "soyabin",
  fry: "fried", fride: "fried",
  panir: "paneer", paner: "paneer",
  crispi: "crispy", krispy: "crispy",
  haka: "hakka",
};

const DISH_STOP = new Set(["and", "with", "in", "of", "the", "n", "a", "an", "end", "ka", "ki", "ke", "wala", "wali"]);
const FILLER = new Set([
  "please", "pls", "plz", "add", "give", "me", "i", "want", "need", "like", "get", "bhai", "bhaiya", "sir", "madam",
  "mujhe", "chahiye", "chahie", "dena", "de", "dijiye", "dijiyega", "kijiye", "karo", "kar", "order", "plate", "plates",
  "portion", "portions", "plet", "more", "bill", "to", "toh", "hai", "ye", "yeh", "do", "no",
]);
const JOINERS = new Set(["and", "aur", "plus", "also", "phir", "then", "or"]);

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, ek: 1, ik: 1,
  two: 2, do: 2,
  three: 3, teen: 3, tin: 3,
  four: 4, char: 4, chaar: 4,
  five: 5, panch: 5, paanch: 5, pach: 5, paach: 5,
  six: 6, chhe: 6, chhah: 6, chah: 6, che: 6, chhey: 6,
  seven: 7, saat: 7, sat: 7,
  eight: 8, aath: 8, aat: 8, ath: 8,
  nine: 9, nau: 9,
  ten: 10, das: 10,
};
// These are common words too, so they count as a number only at the start or after "and".
const WEAK_NUMBERS = new Set(["a", "an", "one", "do"]);

const HALF = new Set(["half", "haf", "aadha", "adha", "aadhi", "adhi", "aadhaa", "haaf"]);
const FULL = new Set(["full", "ful", "phul", "poora", "pura", "pooraa", "fool"]);

/** What the spoken words sound like with the vowels taken out, so "chikan" and "chicken" meet. */
export function skeleton(word: string): string {
  return word
    .toLowerCase()
    .replace(/x/g, "ks")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/ch/g, "C")
    .replace(/sh/g, "s")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/bh/g, "b")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/[cq]/g, "k")
    .replace(/z/g, "s")
    .replace(/w/g, "v")
    .replace(/[gj]/g, "j")
    .replace(/[aeiouyh]/g, "")
    .replace(/(.)\1+/g, "$1");
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]!;
      row[j] = Math.min(above + 1, row[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length]!;
}

const stem = (word: string) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);

/** 1 for the same word, a little less for one that sounds like it, 0 for another word. */
function similar(a: string, b: string): number {
  if (a === b) return 1;
  const [sa, sb] = [stem(a), stem(b)];
  if (sa === sb) return 1;
  // The sound is compared with and without a closing "s", since "raais" is "rice".
  for (const [x, y] of [[a, b], [sa, sb]] as const) {
    const [kx, ky] = [skeleton(x), skeleton(y)];
    if (kx && kx === ky && (kx.length > 1 || x[0] === y[0])) return 0.9;
  }
  const shortest = Math.min(sa.length, sb.length);
  const limit = shortest >= 8 ? 2 : shortest >= 4 ? 1 : 0;
  return limit && distance(sa, sb) <= limit ? 0.85 : 0;
}

/** Lower-case words in English letters, with the many spellings of a dish word made one. */
export function wordsOf(text: string): string[] {
  return romanize(text.toLowerCase())
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (Object.hasOwn(SAME, word) ? SAME[word]! : word));
}

function quantity(word: string): number | null {
  if (/^\d{1,2}$/.test(word)) {
    const n = Number(word);
    return n >= 1 && n <= MAX_QTY ? n : null;
  }
  return Object.hasOwn(NUMBER_WORDS, word) ? NUMBER_WORDS[word]! : null;
}

// ------------------------------------------------------------------ matching

type Spoken = { text: string; covers: number[] };

/** Each spoken word, and each pair joined ("soya" "bean" for "soyabin"). */
function spokenVariants(tokens: string[]): Spoken[] {
  const out: Spoken[] = tokens.map((text, i) => ({ text, covers: [i] }));
  for (let i = 0; i + 1 < tokens.length; i++) out.push({ text: tokens[i]! + tokens[i + 1]!, covers: [i, i + 1] });
  return out;
}

/** 0 to 1: how well the spoken words are one menu name. */
function score(nameWords: string[], spoken: string[]): number {
  if (nameWords.length === 0 || spoken.length === 0) return 0;
  const variants = spokenVariants(spoken);
  const used = new Set<number>();
  let matched = 0;
  for (const word of nameWords) {
    let best: { variant: Spoken; value: number } | null = null;
    for (const variant of variants) {
      if (variant.covers.some((i) => used.has(i))) continue;
      const value = similar(word, variant.text);
      if (value > (best?.value ?? 0)) best = { variant, value };
    }
    if (best) {
      matched += best.value;
      for (const i of best.variant.covers) used.add(i);
    }
  }
  const recall = matched / nameWords.length;
  const precision = used.size / spoken.length;
  return recall * 0.6 + precision * 0.4;
}

const MIN_SCORE = 0.55;
const SURE_SCORE = 0.85;

const nameWords = (name: string) => wordsOf(name).filter((word) => !DISH_STOP.has(word));

type Candidate = { choice: Choice; name: string; detail: string; score: number; available: boolean };

function dishCandidate(dish: Dish, spoken: string[], size: "half" | "full" | null, catalog: Catalog): Candidate {
  let sizeId: string | null = null;
  let detail = "";
  const own = size === "half" ? dish.sizes.find((entry) => /half/i.test(entry.name)) : undefined;
  if (own) {
    sizeId = own.id;
    detail = own.name;
  } else {
    // "Small", "Large" and other sizes this dish has, said aloud.
    const named = dish.sizes.find((entry) => wordsOf(entry.name).every((word) => spoken.includes(word)));
    if (named) {
      sizeId = named.id;
      detail = named.name;
    }
  }
  const choice: Choice = { type: "dish", id: dish.id, sizeId, addonIds: [] };
  return {
    choice,
    name: dish.name,
    detail: detail || (size === "half" ? "No half size: full price" : dish.sizes.length ? "Full" : ""),
    score: score(nameWords(dish.name), spoken.filter((word) => !(sizeId && wordsOf(detail).includes(word)))),
    available: canAdd(choice, catalog),
  };
}

function feastCandidate(feast: Feast, spoken: string[], catalog: Catalog): Candidate {
  const choice: Choice = { type: "feast", id: feast.id };
  return {
    choice,
    name: feast.name,
    detail: feast.serves,
    score: score(nameWords(feast.name), spoken),
    available: canAdd(choice, catalog),
  };
}

function bestMatches(words: string[], size: "half" | "full" | null, catalog: Catalog): Candidate[] {
  const all = [
    ...catalog.categories.flatMap((category) => category.dishes.map((dish) => dishCandidate(dish, words, size, catalog))),
    ...catalog.feasts.map((feast) => feastCandidate(feast, words, catalog)),
  ]
    .filter((entry) => entry.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  if (all.length === 0) return [];
  const floor = Math.max(MIN_SCORE, all[0]!.score - 0.2);
  return all.filter((entry) => entry.score >= floor).slice(0, 5);
}

// ------------------------------------------------------------------ the whole sentence

type Segment = { qty: number | null; words: string[] };

const isContent = (word: string) => !FILLER.has(word) && !JOINERS.has(word) && !HALF.has(word) && !FULL.has(word);

/** Cuts the sentence where a new number starts. */
function segments(words: string[]): Segment[] {
  const out: Segment[] = [];
  let current: Segment = { qty: null, words: [] };
  const flush = () => {
    while (JOINERS.has(current.words[0] ?? "")) current.words.shift();
    while (JOINERS.has(current.words.at(-1) ?? "")) current.words.pop();
    if (current.words.length || current.qty !== null) out.push(current);
    current = { qty: null, words: [] };
  };
  words.forEach((word, i) => {
    const n = quantity(word);
    const afterJoiner = i === 0 || JOINERS.has(words[i - 1] ?? "");
    if (n !== null && (!WEAK_NUMBERS.has(word) || afterJoiner)) {
      if (current.words.some(isContent)) flush();
      current.qty = n;
    } else {
      current.words.push(word);
    }
  });
  flush();

  // "chicken fried rice 2": a lone number after a line with none belongs to that line.
  const merged: Segment[] = [];
  for (const segment of out) {
    const previous = merged.at(-1);
    if (segment.words.some(isContent)) merged.push(segment);
    else if (segment.qty !== null && previous && previous.qty === null) previous.qty = segment.qty;
  }
  return merged;
}

/** The words either side of an "and" inside a dish name, such as "hot" and "sour". */
function andPairs(catalog: Catalog): [string, string][] {
  const names = [...catalog.categories.flatMap((c) => c.dishes.map((d) => d.name)), ...catalog.feasts.map((f) => f.name)];
  return names.flatMap((name) => {
    const words = wordsOf(name);
    return words.flatMap((word, i): [string, string][] =>
      word === "and" && words[i - 1] && words[i + 1] ? [[words[i - 1]!, words[i + 1]!]] : [],
    );
  });
}

function toLine(words: string[], qty: number, catalog: Catalog): { line?: VoiceLine; unheard?: string; soldOut?: string } | null {
  const size = words.some((word) => HALF.has(word)) ? "half" : words.some((word) => FULL.has(word)) ? "full" : null;
  const spoken = words.filter(isContent).filter((word) => !DISH_STOP.has(word));
  if (spoken.length === 0) return null;

  const matches = bestMatches(spoken, size, catalog);
  const said = words.join(" ");
  if (matches.length === 0) return { unheard: said };

  const open = matches.filter((entry) => entry.available);
  if (open.length === 0) return { soldOut: matches[0]!.name };
  const [first, second] = open;
  return {
    line: {
      said,
      qty: Math.min(qty, MAX_QTY),
      options: open.map(({ choice, name, detail, score: value }) => ({ choice, name, detail, score: value })),
      sure: first!.score >= SURE_SCORE && (!second || first!.score - second.score >= 0.12),
    },
  };
}

/** Reads one spoken order against the menu. */
export function parseOrder(text: string, catalog: Catalog): VoiceResult {
  const result: VoiceResult = { lines: [], unheard: [], soldOut: [] };
  const pairs = andPairs(catalog);
  const inName = (before: string | undefined, after: string | undefined) =>
    !!before && !!after && pairs.some(([a, b]) => similar(a, before) >= 0.85 && similar(b, after) >= 0.85);

  for (const segment of segments(wordsOf(text))) {
    // "Hot and sour soup" is one dish; "fried rice and manchurian" is two.
    const parts: string[][] = [[]];
    segment.words.forEach((word, i) => {
      if (JOINERS.has(word) && !(word === "and" && inName(segment.words[i - 1], segment.words[i + 1]))) parts.push([]);
      else parts.at(-1)!.push(word);
    });
    let first = true;
    for (const part of parts) {
      if (!part.some(isContent)) continue;
      const answer = toLine(part, first ? (segment.qty ?? 1) : 1, catalog);
      first = false;
      if (!answer) continue;
      if (answer.line) result.lines.push(answer.line);
      if (answer.unheard) result.unheard.push(answer.unheard);
      if (answer.soldOut) result.soldOut.push(answer.soldOut);
    }
  }
  return result;
}
