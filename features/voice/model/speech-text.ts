import { spellOut } from "./spoken-numbers";
import { canEndWith } from "./turn-end";

/**
 * Words in each piece of the voice. The first ones are short, so the voice
 * starts early, and they grow because making a sound has a fixed cost: with
 * three words at a time, it takes longer to make than to hear.
 */
const PIECE_WORDS = [5, 5, 6, 8, 10, 12];
/** A sentence this short is said together with the next one. */
const MIN_SENTENCE_WORDS = 3;
/** One or two words are not left alone at the end of a sentence. */
const LOOK_AHEAD = 2;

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

const SENTENCE_END = /[.!?…]+["”»)]*$/;
const PAUSE = /[,;:]$/;

/** Where the next piece ends, or -1 when it is not all written yet. */
function findPieceEnd(text: string, from: number, wanted: number): number {
  const words = [...text.slice(from).matchAll(/(\S+)(\s+)/g)];
  const isLast = (index: number) =>
    SENTENCE_END.test(words[index][1]) || words[index][2].includes("\n");
  let count = 0;
  for (const [index, match] of words.entries()) {
    const word = match[1];
    if (/[\p{L}\p{N}]/u.test(word)) count += 1;
    const end = from + match.index + word.length;
    if (isLast(index)) {
      if (count >= MIN_SENTENCE_WORDS) return end;
      continue;
    }
    const enough = PAUSE.test(word) ? wanted - Math.ceil(wanted / 3) : wanted;
    if (count < enough || !canEndWith(word)) continue;
    for (let ahead = index + 1; ahead <= index + LOOK_AHEAD; ahead++) {
      if (ahead >= words.length) return -1;
      if (isLast(ahead)) {
        return from + words[ahead].index + words[ahead][1].length;
      }
    }
    return end;
  }
  return -1;
}

/**
 * Splits an answer that is still being written into pieces ready to be spoken. Call `read` with the whole text so far, and `finish` when it ends.
 */
export class SentenceReader {
  private position = 0;
  private count = 0;

  read(written: string): string[] {
    const text = withoutCode(written);
    const sentences: string[] = [];
    const next = () =>
      findPieceEnd(
        text,
        this.position,
        PIECE_WORDS[Math.min(this.count, PIECE_WORDS.length - 1)],
      );
    for (let end = next(); end !== -1; end = next()) {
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
    if (!/[\p{L}\p{N}]/u.test(sentence)) return;
    into.push(sentence);
    this.count += 1;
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
