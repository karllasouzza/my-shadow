const FENCE = /^\s*(```|~~~)/;

/**
 * Separates an answer that is still being written into the part that no longer
 * changes and the block being written now. Only the second one is read and
 * drawn again for each new word, which keeps long answers quick.
 */
export function splitLiveMarkdown(content: string): {
  done: string;
  live: string;
} {
  let isInsideCode = false;
  let start = 0;
  let end = 0;

  for (const line of content.split("\n")) {
    end += line.length + 1;
    if (FENCE.test(line)) isInsideCode = !isInsideCode;
    // The last line has no break after it, so it is never a finished block.
    if (!isInsideCode && line.trim() === "" && end <= content.length) {
      start = end;
    }
  }

  return { done: content.slice(0, start), live: content.slice(start) };
}
