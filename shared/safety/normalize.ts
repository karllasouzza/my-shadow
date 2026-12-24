import { KEY_WORDS, NOT_KEY_WORDS } from "./patterns";

/** How people type and how the voice model writes what it hears. */
const SHORT_FORMS: Record<string, string> = {
  n: "nao",
  naum: "nao",
  num: "nao",
  q: "que",
  ki: "que",
  qr: "quero",
  qro: "quero",
  qero: "quero",
  kero: "quero",
  qria: "queria",
  keria: "queria",
  to: "estou",
  tou: "estou",
  ta: "esta",
  tava: "estava",
  pra: "para",
  pro: "para",
  p: "para",
  mto: "muito",
  mt: "muito",
  vc: "voce",
  hj: "hoje",
  d: "de",
  eh: "e",
  mermo: "mesmo",
  msm: "mesmo",
  ngm: "ninguem",
  nngm: "ninguem",
  tbm: "tambem",
  morre: "morrer",
  vive: "viver",
  acorda: "acordar",
  sumi: "sumir",
  suma: "sumir",
};

/** One letter changed, missing, added or swapped with the next one. */
function isOneEditAway(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (
    end < Math.min(a.length, b.length) - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end++;
  }
  const restA = a.slice(start, a.length - end);
  const restB = b.slice(start, b.length - end);
  if (restA.length <= 1 && restB.length <= 1) return true;
  return (
    restA.length === 2 &&
    restB.length === 2 &&
    restA[0] === restB[1] &&
    restA[1] === restB[0]
  );
}

/** The voice model often loses the end: "voltei a me corta". */
const CUT_VERB =
  /\b((?:quero|queria|vou|nao quero mais|voltei a me|vontade de me|pensando em me|quero me) (?:acaba|corta|mata|existi|vive|morre|sumi|machuca))\b/g;

const keyWords = new Set(KEY_WORDS);

function fixWord(word: string): string {
  const short = SHORT_FORMS[word];
  if (short) return short;
  if (word.length < 5 || keyWords.has(word) || NOT_KEY_WORDS.has(word)) {
    return word;
  }
  return (
    KEY_WORDS.find((key) => key[0] === word[0] && isOneEditAway(word, key)) ??
    word
  );
}

/** Lower case, no accents or punctuation, short forms and typos fixed. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/(\p{L})\1{2,}/gu, "$1")
    .trim()
    .split(" ")
    .map(fixWord)
    .join(" ")
    .replace(CUT_VERB, "$1r");
}
