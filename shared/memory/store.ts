import memoryState$, { isMemoryAvailable } from "@/database/memory";
import type {
  Memory,
  MemorySource,
  MemorySuggestion,
} from "@/database/memory/types";
import { generateUUID } from "@/shared/random-id";
import { batch } from "@legendapp/state";
import { estimateTokens, MAX_PINNED_TOKENS, memoryLine } from "./prompt-text";
import { clearSearchCache } from "./search";
import { fingerprint, normalize } from "./text";

export const MAX_MEMORIES = 1000;
export const MAX_MEMORY_LENGTH = 200;
export const MAX_SUGGESTIONS = 10;

export type MemoryFailure =
  | "unavailable"
  | "disabled"
  | "empty"
  | "too_long"
  | "full"
  | "pinned_full"
  | "duplicate"
  | "not_found";

export type MemoryResult =
  | { ok: true; memory: Memory; updated: boolean }
  | { ok: false; reason: MemoryFailure };

export type MemoryStatus = "on" | "off" | "unavailable";

const fail = (reason: MemoryFailure): MemoryResult => ({ ok: false, reason });

// ─── Reading ───

export function getMemoryStatus(): MemoryStatus {
  if (!isMemoryAvailable) return "unavailable";
  return memoryState$.enabled.get() ? "on" : "off";
}

/** Every memory, the most recent first. */
export function listMemories(): Memory[] {
  return Object.values(memoryState$.items.get() ?? {}).sort((a, b) =>
    b.saidAt.localeCompare(a.saidAt),
  );
}

export function listSuggestions(): MemorySuggestion[] {
  return Object.values(memoryState$.suggestions.get() ?? {}).sort((a, b) =>
    b.saidAt.localeCompare(a.saidAt),
  );
}

export const isRemembered = (messageId: string): boolean =>
  listMemories().some((memory) => memory.messageId === messageId);

export const countFromConversation = (conversationId: string): number =>
  listMemories().filter((m) => m.conversationId === conversationId).length;

// ─── Forgetting ───

type ForgetListener = (conversationIds: string[]) => void;
const forgetListeners = new Set<ForgetListener>();

/**
 * Tells which conversations had a forgotten or corrected text in their prompt,
 * so that their KV caches can be erased. Returns the unsubscribe function.
 */
export function onMemoryForgotten(listener: ForgetListener): () => void {
  forgetListeners.add(listener);
  return () => void forgetListeners.delete(listener);
}

function notifyForgotten(memories: readonly Memory[]): void {
  const ids = [...new Set(memories.flatMap((memory) => memory.usedIn))];
  if (ids.length > 0) forgetListeners.forEach((listener) => listener(ids));
}

function removeMemories(memories: readonly Memory[]): void {
  batch(() => {
    for (const { id } of memories) {
      memoryState$.items[id].delete();
      clearSearchCache(id);
    }
  });
  notifyForgotten(memories);
}

export function forgetMemory(id: string): void {
  const memory = memoryState$.items[id].peek();
  if (memory) removeMemories([memory]);
}

/** Forgets what came from a conversation. Returns how many memories. */
export function forgetConversation(conversationId: string): number {
  const memories = listMemories().filter(
    (memory) => memory.conversationId === conversationId,
  );
  batch(() => {
    for (const suggestion of listSuggestions()) {
      if (suggestion.conversationId === conversationId) {
        memoryState$.suggestions[suggestion.id].delete();
      }
    }
    removeMemories(memories);
  });
  return memories.length;
}

export function forgetEverything(): void {
  const memories = listMemories();
  batch(() => {
    memoryState$.items.set({});
    memoryState$.suggestions.set({});
    memoryState$.refused.set([]);
    memoryState$.openings.set([]);
    memoryState$.nudges.set(undefined);
  });
  clearSearchCache();
  notifyForgotten(memories);
}

// ─── Saving ───

export function setMemoryEnabled(enabled: boolean): void {
  memoryState$.enabled.set(enabled);
}

function checkText(text: string): MemoryFailure | null {
  if (!normalize(text)) return "empty";
  return text.length > MAX_MEMORY_LENGTH ? "too_long" : null;
}

const findByText = (text: string): Memory | undefined => {
  const wanted = normalize(text);
  return listMemories().find((memory) => normalize(memory.text) === wanted);
};

/** Messages read back from the chat storage carry Date objects, not text. */
const toIsoText = (date: string | Date): string =>
  typeof date === "string" ? date : date.toISOString();

/** Saves something the person said. An equal memory only gets the new date. */
export function remember(
  input: MemorySource & { text: string; quote: string },
): MemoryResult {
  const status = getMemoryStatus();
  if (status !== "on") {
    return fail(status === "off" ? "disabled" : "unavailable");
  }

  const text = input.text.trim();
  const problem = checkText(text);
  if (problem) return fail(problem);

  const { conversationId, messageId } = input;
  const saidAt = toIsoText(input.saidAt);
  const existing = findByText(text);
  if (existing) {
    // An older message must not replace the date of a newer one.
    const memory =
      saidAt > existing.saidAt
        ? { ...existing, conversationId, messageId, saidAt }
        : existing;
    memoryState$.items[existing.id].set(memory);
    return { ok: true, memory, updated: true };
  }

  if (listMemories().length >= MAX_MEMORIES) return fail("full");

  const memory: Memory = {
    id: generateUUID(),
    text,
    quote: input.quote,
    conversationId,
    messageId,
    saidAt,
    pinned: false,
    usedIn: [],
  };
  memoryState$.items[memory.id].set(memory);
  return { ok: true, memory, updated: false };
}

function pinnedFits(memory: Memory): boolean {
  const others = listMemories().filter((m) => m.pinned && m.id !== memory.id);
  const lines = [...others, memory].map(memoryLine).join("\n");
  return estimateTokens(lines) <= MAX_PINNED_TOKENS;
}

/** Changes what the model reads. The original quote stays. */
export function correctMemory(id: string, newText: string): MemoryResult {
  const current = memoryState$.items[id].peek();
  if (!current) return fail("not_found");

  const text = newText.trim();
  const problem = checkText(text);
  if (problem) return fail(problem);
  const twin = findByText(text);
  if (twin && twin.id !== id) return fail("duplicate");

  const memory: Memory = { ...current, text, usedIn: [] };
  if (memory.pinned && !pinnedFits(memory)) return fail("pinned_full");

  memoryState$.items[id].set(memory);
  if (text !== current.text) notifyForgotten([current]);
  return { ok: true, memory, updated: true };
}

/** Pinned memories go in every prompt, so together they have a size limit. */
export function setPinned(id: string, pinned: boolean): MemoryResult {
  const current = memoryState$.items[id].peek();
  if (!current) return fail("not_found");
  const memory: Memory = { ...current, pinned };
  if (pinned && !pinnedFits(memory)) return fail("pinned_full");
  memoryState$.items[id].set(memory);
  return { ok: true, memory, updated: true };
}

export function markUsed(ids: readonly string[], conversationId: string): void {
  batch(() => {
    for (const id of ids) {
      const memory = memoryState$.items[id].peek();
      if (memory && !memory.usedIn.includes(conversationId)) {
        memoryState$.items[id].usedIn.set([...memory.usedIn, conversationId]);
      }
    }
  });
}

// ─── Suggestions ───

export interface PersonMessage {
  id: string;
  content: string;
  createdAt: string;
}

/**
 * Keeps the excerpts the model picked, waiting for the person's answer. An
 * excerpt that is not word for word in one of the messages is dropped, because
 * the model may have made it up. Returns how many were kept.
 */
export function suggest(
  excerpts: readonly string[],
  conversationId: string,
  messages: readonly PersonMessage[],
): number {
  if (getMemoryStatus() !== "on") return 0;

  let added = 0;
  for (const excerpt of excerpts) {
    const quote = excerpt.trim();
    const pending = listSuggestions();
    if (pending.length >= MAX_SUGGESTIONS) break;

    const source = messages.find((message) => message.content.includes(quote));
    if (!source || checkText(quote) || findByText(quote)) continue;
    const mark = fingerprint(quote);
    if (memoryState$.refused.peek()?.includes(mark)) continue;
    if (pending.some((s) => fingerprint(s.quote) === mark)) continue;

    const id = generateUUID();
    memoryState$.suggestions[id].set({
      id,
      quote,
      conversationId,
      messageId: source.id,
      saidAt: toIsoText(source.createdAt),
    });
    added++;
  }
  return added;
}

export function acceptSuggestion(id: string, text?: string): MemoryResult {
  const suggestion = memoryState$.suggestions[id].peek();
  if (!suggestion) return fail("not_found");
  const result = remember({ ...suggestion, text: text ?? suggestion.quote });
  if (result.ok) memoryState$.suggestions[id].delete();
  return result;
}

export function refuseSuggestion(id: string): void {
  const suggestion = memoryState$.suggestions[id].peek();
  if (!suggestion) return;
  batch(() => {
    memoryState$.refused.set((marks) => [
      ...marks,
      fingerprint(suggestion.quote),
    ]);
    memoryState$.suggestions[id].delete();
  });
}
