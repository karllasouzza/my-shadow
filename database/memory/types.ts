export interface MemorySource {
  conversationId: string;
  messageId: string;
  /** When the person said it, in ISO 8601. */
  saidAt: string;
}

export interface Memory extends MemorySource {
  id: string;
  /** What the model reads. The person can correct it. */
  text: string;
  /** What the person wrote, never changed. */
  quote: string;
  pinned: boolean;
  /** Conversations whose prompts carried this memory. */
  usedIn: string[];
}

export interface MemorySuggestion extends MemorySource {
  id: string;
  quote: string;
}

/** What opened a call, without its text, so that it is not repeated soon. */
export interface UsedOpening {
  kind: string;
  item: string;
  /** In milliseconds. */
  at: number;
}

/** How the person took what the cat said in their silences. */
export interface NudgeCounts {
  /** When the first one was counted, in milliseconds. */
  since: number;
  answered: number;
  ignored: number;
  cut: number;
}

export interface MemoryState {
  enabled: boolean;
  items: Record<string, Memory>;
  suggestions: Record<string, MemorySuggestion>;
  /** Fingerprints of refused suggestions, so they are not made again. */
  refused: string[];
  /** Neither exists for people who already used the app. */
  openings?: UsedOpening[];
  nudges?: NudgeCounts;
}
