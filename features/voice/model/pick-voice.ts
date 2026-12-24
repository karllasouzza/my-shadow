export interface VoiceOption {
  identifier: string;
  language: string;
  quality: string;
}

function score(voice: VoiceOption): number {
  const language = voice.language.toLowerCase().replace("_", "-");
  const id = voice.identifier.toLowerCase();
  return (
    (language === "pt-br" ? 4 : 0) +
    (voice.quality === "Enhanced" ? 2 : 0) +
    (id.endsWith("-local") ? 1 : 0)
  );
}

/**
 * The Portuguese voices that speak without the internet, best first. Google's
 * voices say "network" in their name when they send the text to a server, and
 * the conversation must not leave the phone.
 */
export function rankVoices(voices: readonly VoiceOption[]): string[] {
  return voices
    .filter(
      (voice) =>
        /^pt\b/i.test(voice.language.replace("_", "-")) &&
        !/network/i.test(voice.identifier),
    )
    .sort((a, b) => score(b) - score(a))
    .map((voice) => voice.identifier);
}
