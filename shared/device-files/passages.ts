import { keywords } from "@/shared/memory/text";

const PASSAGE_CHARS = 400;

export interface Passage {
  readonly text: string;
  readonly words: ReadonlySet<string>;
}

/** Where to cut, preferring the end of a line, then of a sentence, then of a word. */
function cutPoint(text: string): number {
  for (const separator of ["\n", ". ", " "]) {
    const at = text.lastIndexOf(separator, PASSAGE_CHARS);
    if (at > PASSAGE_CHARS / 2) return at + separator.length;
  }
  return PASSAGE_CHARS;
}

export function splitPassages(text: string): Passage[] {
  let rest = text
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n[\n ]*/g, "\n")
    .trim();
  const passages: Passage[] = [];
  while (rest) {
    const end = rest.length > PASSAGE_CHARS ? cutPoint(rest) : rest.length;
    const passage = rest.slice(0, end).trim();
    passages.push({ text: passage, words: new Set(keywords(passage)) });
    rest = rest.slice(end).trimStart();
  }
  return passages;
}

/** How much of the search is in a set of words or in the passage, from 0 to 1. */
export function coverage(
  words: readonly string[],
  name: ReadonlySet<string>,
  passage?: Passage,
): number {
  const found = words.filter((w) => name.has(w) || passage?.words.has(w));
  return words.length === 0 ? 0 : found.length / words.length;
}

export function bestPassage(
  words: readonly string[],
  passages: readonly Passage[],
): number {
  const none = new Set<string>();
  let best = 0;
  let bestScore = 0;
  passages.forEach((passage, index) => {
    const score = coverage(words, none, passage);
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return best;
}

const PARTS_PASSAGES = 6;

export interface TextPart {
  readonly text: string;
  /** Counted from 1. */
  readonly part: number;
  readonly parts: number;
}

/**
 * A part of a text that fits in the context of the model: the one closest to
 * the words, or the one with that number when there are no words.
 */
export function readPart(
  text: string,
  words: readonly string[],
  part = 1,
): TextPart {
  const passages = splitPassages(text);
  const parts = Math.ceil(passages.length / PARTS_PASSAGES);
  const wanted =
    words.length > 0
      ? Math.floor(bestPassage(words, passages) / PARTS_PASSAGES) + 1
      : Math.min(Math.max(1, Math.trunc(part) || 1), Math.max(1, parts));
  const start = (wanted - 1) * PARTS_PASSAGES;
  return {
    text: passages
      .slice(start, start + PARTS_PASSAGES)
      .map((passage) => passage.text)
      .join("\n"),
    part: wanted,
    parts,
  };
}
