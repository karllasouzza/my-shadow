import { keywords } from "./text";

/** Usual BM25 values: word repetition and text length weights. */
const K1 = 1.2;
const B = 0.75;

/** The previous message only completes the subject of the current one. */
const PREVIOUS_WEIGHT = 0.5;

export interface Searchable {
  id: string;
  text: string;
  saidAt: string;
}

const keywordCache = new Map<string, { text: string; words: string[] }>();

function cachedKeywords({ id, text }: Searchable): string[] {
  const cached = keywordCache.get(id);
  if (cached?.text === text) return cached.words;
  const words = keywords(text);
  keywordCache.set(id, { text, words });
  return words;
}

/** Drops the words kept for a memory. Without an id, drops all of them. */
export function clearSearchCache(id?: string): void {
  if (id === undefined) keywordCache.clear();
  else keywordCache.delete(id);
}

/**
 * Memories that share a relevant word with the message, best first (BM25).
 * On a tie, the most recent one comes first.
 */
export function searchMemories<T extends Searchable>(
  memories: readonly T[],
  message: string,
  previousMessage = "",
): T[] {
  const weights = new Map<string, number>();
  for (const word of keywords(previousMessage)) {
    weights.set(word, PREVIOUS_WEIGHT);
  }
  for (const word of keywords(message)) weights.set(word, 1);
  if (weights.size === 0 || memories.length === 0) return [];

  const documents = memories.map(cachedKeywords);
  const averageLength =
    documents.reduce((sum, words) => sum + words.length, 0) / documents.length;

  const frequency = new Map<string, number>();
  for (const words of documents) {
    for (const word of new Set(words)) {
      if (weights.has(word)) {
        frequency.set(word, (frequency.get(word) ?? 0) + 1);
      }
    }
  }

  const scored: { memory: T; score: number }[] = [];
  documents.forEach((words, index) => {
    let score = 0;
    for (const [word, weight] of weights) {
      const count = words.filter((w) => w === word).length;
      if (count === 0) continue;
      const matches = frequency.get(word)!;
      const rarity = Math.log(
        1 + (documents.length - matches + 0.5) / (matches + 0.5),
      );
      const length = K1 * (1 - B + (B * words.length) / averageLength);
      score += (weight * rarity * count * (K1 + 1)) / (count + length);
    }
    if (score > 0) scored.push({ memory: memories[index], score });
  });

  return scored
    .sort(
      (a, b) =>
        b.score - a.score || b.memory.saidAt.localeCompare(a.memory.saidAt),
    )
    .map(({ memory }) => memory);
}
