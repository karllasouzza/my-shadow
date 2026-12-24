/** What people say to show that they are listening, not to take the turn. */
const LISTENING_SOUNDS = new Set(
  "a ah aha ahã aham ahn ã ha hã hm hmm hum huhum mhm mm uh uhum um".split(" "),
);

/** Whether what was heard over the cat asks her to stop and answer. */
export function isInterruption(text: string): boolean {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .some((word) => word !== "" && !LISTENING_SOUNDS.has(word));
}
