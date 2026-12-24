import { spellOut } from "./spoken-numbers";

/** Below this, a sentence waits for the next one, so the voice does not chop. */
const MIN_SENTENCE_LENGTH = 12;
/** Text without punctuation is cut here, so the voice does not wait forever. */
const MAX_SENTENCE_LENGTH = 220;
/** The first words are shorter, because the person is waiting in silence. */
const MAX_FIRST_LENGTH = 60;

/** Turns written text into something that sounds right when read aloud. */
export function toSpeakable(text: string): string {
  const plain = text
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/^\s*(?:[-*+•]|\d+[.)])\s+/gm, "")
    .replace(/[*_`~#>|]/g, "")
    .replace(/[\p{Extended_Pictographic}\u200D\uFE0F]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return spellOut(plain);
}

/** Blanks the code, even unfinished, keeping every other letter in its place. */
const withoutCode = (text: string) =>
  text.replace(/```[\s\S]*?(```|$)/g, (code) => " ".repeat(code.length));

const SENTENCE_END = /[.!?…]+["”»)]*(?=\s)|\n+/g;
/** The first words can be said before the sentence ends. */
const FIRST_END = /[.!?…:;,]+["”»)]*(?=\s)|\n+/g;

function findSentenceEnd(text: string, from: number): number {
  const isFirst = from === 0;
  const boundary = isFirst ? FIRST_END : SENTENCE_END;
  const longest = isFirst ? MAX_FIRST_LENGTH : MAX_SENTENCE_LENGTH;
  boundary.lastIndex = from;

  for (let match = boundary.exec(text); match; match = boundary.exec(text)) {
    const end = match.index + match[0].length;
    if (end - from >= MIN_SENTENCE_LENGTH) {
      return end - from <= longest ? end : cutAtSpace(text, from, longest);
    }
  }
  return text.length - from > longest ? cutAtSpace(text, from, longest) : -1;
}

function cutAtSpace(text: string, from: number, longest: number): number {
  const limit = from + longest;
  const comma = text.lastIndexOf(", ", limit);
  if (comma > from + MIN_SENTENCE_LENGTH) return comma + 1;
  const space = text.lastIndexOf(" ", limit);
  return space > from ? space : limit;
}

/**
 * Splits an answer that is still being written into sentences ready to be
 * spoken. Call `read` with the whole text so far, and `finish` when it ends.
 */
export class SentenceReader {
  private position = 0;

  read(written: string): string[] {
    const text = withoutCode(written);
    const sentences: string[] = [];
    for (
      let end = findSentenceEnd(text, this.position);
      end !== -1;
      end = findSentenceEnd(text, this.position)
    ) {
      this.take(text, end, sentences);
    }
    return sentences;
  }

  finish(text: string): string[] {
    const sentences = this.read(text);
    this.take(withoutCode(text), text.length, sentences);
    return sentences;
  }

  private take(text: string, end: number, into: string[]) {
    const sentence = toSpeakable(text.slice(this.position, end));
    this.position = Math.max(this.position, end);
    if (/[\p{L}\p{N}]/u.test(sentence)) into.push(sentence);
  }
}

// Whisper writes these when it hears only silence or noise.
const SILENCE_PHRASES =
  /^(legendas? (pela|por|e)\b.*|.*amara\.org.*|(e )?obrigad[oa] por assistir.*|e a[ií],? pessoal[.!]*|tchau[.,!]* tchau[.!]*)$/i;

/** Removes sound marks such as "[Música]" and phrases invented from silence. */
export function cleanTranscript(text: string): string {
  const cleaned = text
    .replace(/\[[^\]]*\]|\([^)]*\)|[♪♫]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!/[\p{L}\p{N}]/u.test(cleaned)) return "";
  return SILENCE_PHRASES.test(cleaned) ? "" : cleaned;
}
