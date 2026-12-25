/** The line being said, or empty before the voice begins, and the next one. */
export type Caption = readonly [string, string];

/** Fits the width of a small phone with the letters of the caption. */
const LINE_LENGTH = 28;

function toLines(text: string): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + word.length < LINE_LENGTH) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else lines.push(word);
  }
  return lines;
}

/** Follows the voice in two lines, instead of showing the whole answer. */
export class Captions {
  private lines: string[] = [];
  /** The first line of each piece that was not said yet. */
  private starts: number[] = [];
  /** The line being said, or -1 while there is no voice. */
  private position = -1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** What is left of the line being said, when the piece has another one. */
  private rest: { ms: number; since: number; next: () => void } | null = null;

  constructor(private readonly onChange: (caption: Caption) => void) {}

  /** Call it for each piece, in order, as soon as it is known. */
  add(piece: string): void {
    this.starts.push(this.lines.length);
    this.lines.push(...toLines(piece));
    // The second line may have been waiting for it
    if (this.position + 1 >= this.starts.at(-1)!) this.show();
  }

  /** The next piece begins to be heard, and takes `spokenMs`. */
  start(spokenMs: number): void {
    const first = this.starts.shift();
    if (first === undefined) return;
    const end = this.starts[0] ?? this.lines.length;
    const letters = this.lines.slice(first, end).join("").length;
    this.moveTo(first, end, spokenMs / letters);
  }

  /** The voice is on hold, so the line stays. */
  hold(): void {
    if (this.rest && this.timer) this.rest.ms -= Date.now() - this.rest.since;
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  resume(): void {
    clearTimeout(this.timer);
    if (!this.rest) return;
    this.rest.since = Date.now();
    this.timer = setTimeout(this.rest.next, this.rest.ms);
  }

  /** Forgets everything, for a new answer. */
  reset(): void {
    this.stop();
    this.lines = [];
    this.starts = [];
    this.position = -1;
  }

  /** The voice ended, and the last line stays. */
  finish(): void {
    this.stop();
    this.position = this.lines.length - 1;
    this.show();
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.rest = null;
  }

  private moveTo(position: number, end: number, msPerLetter: number): void {
    this.stop();
    this.position = position;
    this.show();
    if (position + 1 >= end) return;
    this.rest = {
      ms: this.lines[position].length * msPerLetter,
      since: 0,
      next: () => this.moveTo(position + 1, end, msPerLetter),
    };
    this.resume();
  }

  private show(): void {
    const { lines, position } = this;
    this.onChange([lines[position] ?? "", lines[position + 1] ?? ""]);
  }
}
