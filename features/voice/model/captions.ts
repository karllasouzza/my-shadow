/** The line being said and the one after it. */
export type Caption = readonly [string, string];

/** Fits the width of a small phone with the letters of the caption. */
const LINE_LENGTH = 28;
/** Measured in both voices. Each piece starts on time, so errors do not add. */
const MS_PER_LETTER = 65;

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
  private position = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Shows the next line, when the piece being said has one. */
  private advance: (() => void) | null = null;

  constructor(private readonly onChange: (caption: Caption) => void) {}

  /** Call it for each piece, in order, as soon as it is known. */
  add(piece: string): void {
    this.starts.push(this.lines.length);
    this.lines.push(...toLines(piece));
    // The second line may have been waiting for it
    if (this.position + 1 >= this.starts.at(-1)!) this.show();
  }

  /** The next piece begins to be said. */
  start(): void {
    const first = this.starts.shift();
    if (first === undefined) return;
    this.moveTo(first, this.starts[0] ?? this.lines.length);
  }

  /** The voice is on hold, so the line stays. */
  hold(): void {
    clearTimeout(this.timer);
  }

  resume(): void {
    this.hold();
    if (!this.advance) return;
    const letters = this.lines[this.position].length;
    this.timer = setTimeout(this.advance, letters * MS_PER_LETTER);
  }

  /** Forgets everything, for a new answer. */
  reset(): void {
    this.hold();
    this.advance = null;
    this.lines = [];
    this.starts = [];
    this.position = 0;
  }

  /** The voice ended, and the last two lines stay. */
  finish(): void {
    this.hold();
    this.advance = null;
    this.position = Math.max(0, this.lines.length - 2);
    this.show();
  }

  private moveTo(position: number, end: number): void {
    this.position = position;
    this.show();
    this.advance =
      position + 1 < end ? () => this.moveTo(position + 1, end) : null;
    this.resume();
  }

  private show(): void {
    const { lines, position } = this;
    this.onChange([lines[position] ?? "", lines[position + 1] ?? ""]);
  }
}
