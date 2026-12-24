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
