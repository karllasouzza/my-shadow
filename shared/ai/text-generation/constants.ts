/** Time between attempts to stop the engine. */
export const STOP_RETRY_MS = 20;

export const STOP_WORDS: readonly string[] = [
  "<|eot_id|>",
  "<|end|>",
  "<|end_of_text|>",
  "<|EOT|>",
  "<|end_of_turn|>",
] as const;
