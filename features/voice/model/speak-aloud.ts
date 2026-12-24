/** Resolves with false when the voice made no sound. */
type Speak = (sentence: string, voice: string) => Promise<boolean>;

/**
 * Android lists voices that are not downloaded yet, and those fail only when
 * used. Tries the next voice until one speaks, and keeps the one that worked.
 */
export function createSpeakAloud(ranked: readonly string[], speak: Speak) {
  let voices = [...ranked];

  return async (sentence: string): Promise<void> => {
    for (const voice of voices) {
      if (await speak(sentence, voice)) {
        voices = [voice, ...voices.filter((other) => other !== voice)];
        return;
      }
    }
    throw new Error("No voice could speak");
  };
}
