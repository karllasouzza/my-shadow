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

export interface MemoryState {
  enabled: boolean;
  items: Record<string, Memory>;
  suggestions: Record<string, MemorySuggestion>;
  /** Fingerprints of refused suggestions, so they are not made again. */
  refused: string[];
}
