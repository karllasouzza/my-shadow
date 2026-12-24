export const MAX_RECALLED = 3;
export const MAX_RECALLED_TOKENS = 120;
export const MAX_PINNED_TOKENS = 80;

/**
 * Portuguese averages more than 3 characters per token in the models of the
 * catalog, so this rounds up and keeps the real count inside the limits.
 */
export const estimateTokens = (text: string): number =>
  Math.ceil(text.length / 3);

/** 2026-03-12T… → 12/03/2026 */
const formatDate = (iso: string): string =>
  iso.slice(0, 10).split("-").reverse().join("/");

export const memoryLine = (memory: { text: string; saidAt: string }): string =>
  `- ${formatDate(memory.saidAt)}: ${memory.text.replace(/\s+/g, " ")}`;
