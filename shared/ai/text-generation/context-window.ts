import type { Message } from "./types";

const REPLY_TOKENS = 512;

interface Fit {
  messages: readonly Message[];
  /** Conversation messages left out, counted from the oldest; 0 when all fit. */
  cut: number;
}

/**
 * Chooses which messages the model reads. Dropping one turn per request would
 * change the start of the prompt every time and make the cache useless, so
 * the cut goes down to half the context and then stays where it is.
 * Returns null when the last user message does not fit by itself.
 */
export async function fitMessages(
  messages: readonly Message[],
  countTokens: (messages: readonly Message[]) => Promise<number>,
  nCtx: number,
  previousCut: number,
  replyTokens = REPLY_TOKENS,
): Promise<Fit | null> {
  // After running out of memory the context may be as small as 512 tokens
  const limit = nCtx - Math.min(replyTokens, nCtx / 2);
  const system = messages.filter((m) => m.role === "system");
  const conversation = messages.filter((m) => m.role !== "system");
  // A turn starts at a user message, so replies and tool results go with it
  const turns = conversation.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const lastTurn = turns.at(-1) ?? 0;

  const from = (cut: number): Fit => ({
    messages: cut === 0 ? messages : [...system, ...conversation.slice(cut)],
    cut,
  });

  // A shorter conversation than before means messages were removed
  const start = previousCut <= lastTurn ? previousCut : 0;
  if ((await countTokens(from(start).messages)) <= limit) return from(start);

  for (const cut of turns.filter((turn) => turn > start && turn < lastTurn)) {
    if ((await countTokens(from(cut).messages)) <= nCtx / 2) return from(cut);
  }
  const last = from(lastTurn);
  return (await countTokens(last.messages)) <= limit ? last : null;
}
