const THINK_OPEN = "<think>";
const THINK_CLOSE = "</think>";

/** Length of the longest suffix of `text` that could be the start of `tag`. */
function partialTagLength(text: string, tag: string): number {
  for (let n = Math.min(text.length, tag.length - 1); n > 0; n--) {
    if (text.endsWith(tag.slice(0, n))) return n;
  }
  return 0;
}

/**
 * Splits a token stream into answer text and `<think>` reasoning, including
 * when a tag arrives broken across tokens. Call `flush()` when the stream ends.
 */
export class ThinkTagParser {
  private inThinkTag = false;
  private buffer = "";

  constructor(
    private readonly open: string = THINK_OPEN,
    private readonly close: string = THINK_CLOSE,
  ) {}

  parse(token: string): { token: string; reasoning: string } {
    const result = { token: "", reasoning: "" };
    this.buffer += token;

    while (this.buffer.length > 0) {
      const tag = this.inThinkTag ? this.close : this.open;
      const target = this.inThinkTag ? "reasoning" : "token";
      const tagIndex = this.buffer.indexOf(tag);

      if (tagIndex === -1) {
        const end = this.buffer.length - partialTagLength(this.buffer, tag);
        result[target] += this.buffer.slice(0, end);
        this.buffer = this.buffer.slice(end);
        break;
      }

      result[target] += this.buffer.slice(0, tagIndex);
      this.buffer = this.buffer.slice(tagIndex + tag.length);
      this.inThinkTag = !this.inThinkTag;
    }

    return result;
  }

  flush(): { token: string; reasoning: string } {
    const rest = this.buffer;
    this.buffer = "";
    return this.inThinkTag
      ? { token: "", reasoning: rest }
      : { token: rest, reasoning: "" };
  }
}
