import type { Memory } from "@/database/memory/types";
import {
  estimateTokens,
  MAX_RECALLED,
  MAX_RECALLED_TOKENS,
  memoryLine,
} from "./prompt-text";
import { searchMemories } from "./search";
import { getMemoryStatus, listMemories, markUsed } from "./store";

const RECALLED_HEADER = "O que a pessoa já contou. Ignore se não ajudar:";
const PINNED_HEADER = "O que a pessoa pediu para nunca esquecer:";

interface PromptMessage {
  id?: string;
  role: string;
  content: string;
}

export interface Recall<T> {
  /** The prompt to send. The messages received are not changed. */
  messages: T[];
  /** What the prompt carries, to keep in the answer (`memoryIds`). */
  memoryIds: string[];
}

const recentFirst = (a: Memory, b: Memory) => b.saidAt.localeCompare(a.saidAt);

/** Fits as many of the best matches as the limits allow. */
function pickRecalled(candidates: readonly Memory[]): Memory[] {
  const picked: Memory[] = [];
  let text = RECALLED_HEADER;
  for (const memory of candidates) {
    if (picked.length === MAX_RECALLED) break;
    const next = `${text}\n${memoryLine(memory)}`;
    if (estimateTokens(next) > MAX_RECALLED_TOKENS) continue;
    picked.push(memory);
    text = next;
  }
  return picked.sort(recentFirst);
}

const block = (header: string, memories: readonly Memory[]): string =>
  [header, ...memories.map(memoryLine)].join("\n");

/**
 * Adds to a prompt what the person asked to remember.
 *
 * Pinned memories open the prompt and stay the same between messages. The ones
 * found for this message go next to it: earlier in the prompt, they would make
 * the model read the whole conversation again.
 */
export function recall<T extends PromptMessage>(
  messages: readonly T[],
  conversationId: string,
  /** Oldest messages that do not fit the context and the model will not read. */
  cutMessages = 0,
): Recall<T | { role: "system"; content: string }> {
  const nothing = { messages: [...messages], memoryIds: [] };
  try {
    if (getMemoryStatus() !== "on") return nothing;
    const all = listMemories();
    const last = messages.findLastIndex(({ role }) => role === "user");
    if (all.length === 0 || last < 0) return nothing;

    const previous = messages
      .slice(0, last)
      .findLast(({ role }) => role === "user");
    const inPrompt = new Set(messages.slice(cutMessages).map(({ id }) => id));
    const pinned = all.filter((memory) => memory.pinned);
    const recalled = pickRecalled(
      searchMemories(
        all.filter((m) => !m.pinned && !inPrompt.has(m.messageId)),
        messages[last].content,
        previous?.content,
      ),
    );

    const next: (T | { role: "system"; content: string })[] = [...messages];
    if (recalled.length > 0) {
      next[last] = {
        ...messages[last],
        content: `${block(RECALLED_HEADER, recalled)}\n\n${messages[last].content}`,
      };
    }
    if (pinned.length > 0) {
      const text = block(PINNED_HEADER, pinned);
      const [first] = messages;
      if (first.role === "system") {
        next[0] = { ...first, content: `${first.content}\n\n${text}` };
      } else {
        next.unshift({ role: "system", content: text });
      }
    }

    const memoryIds = [...pinned, ...recalled].map(({ id }) => id);
    markUsed(memoryIds, conversationId);
    return { messages: next, memoryIds };
  } catch (error) {
    // The message of an error could carry what the person wrote.
    console.error(
      "[memory] Recall failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return nothing;
  }
}
