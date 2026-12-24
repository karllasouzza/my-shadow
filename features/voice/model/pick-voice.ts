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
 * Picks a Portuguese voice that speaks without the internet. Google's voices
 * say "network" in their name when they send the text to a server, and the
 * conversation must not leave the phone.
 */
export function pickVoice(voices: readonly VoiceOption[]): string | null {
  const local = voices.filter(
    (voice) =>
      /^pt\b/i.test(voice.language.replace("_", "-")) &&
      !/network/i.test(voice.identifier),
  );
  if (local.length === 0) return null;
  return local.reduce((best, voice) =>
    score(voice) > score(best) ? voice : best,
  ).identifier;
}
