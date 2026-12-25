import userPreferencesState$ from "@/database/user-preferences/state";
import type { VoiceId } from "@/features/voice/model/sample-player";

/** In the order they are shown. */
export const VOICES: readonly VoiceId[] = ["feminina", "masculina"];

/** The number of each voice inside the speaking model. */
const SPEAKERS: Record<VoiceId, number> = { feminina: 0, masculina: 5 };

export function getVoice(): VoiceId {
  // People who already used the app have no voice saved
  return userPreferencesState$.voice.get() ?? "feminina";
}

export function setVoice(voice: VoiceId): void {
  userPreferencesState$.voice.set(voice);
}

export function speakerOf(voice: VoiceId): number {
  return SPEAKERS[voice];
}

export const bringsUpTopics = (): boolean =>
  userPreferencesState$.bringsUpTopics.get() ?? true;

export function setBringsUpTopics(value: boolean): void {
  userPreferencesState$.bringsUpTopics.set(value);
}

export const isHeadphoneMode = (): boolean =>
  userPreferencesState$.isHeadphoneMode.get() ?? false;

export function setHeadphoneMode(value: boolean): void {
  userPreferencesState$.isHeadphoneMode.set(value);
}
