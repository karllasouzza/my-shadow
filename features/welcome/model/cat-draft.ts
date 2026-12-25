import type { VoiceId } from "@/features/voice/model/sample-player";
import type { CatLook, CatSex } from "@/shared/profile";

export interface CatDraft {
  name: string;
  sex?: CatSex;
  look: CatLook;
  voice: VoiceId;
  /** After that, choosing the sex does not change the voice anymore. */
  hasChosenVoice?: boolean;
}

const SUGGESTED_VOICE: Record<CatSex, VoiceId> = {
  female: "feminina",
  male: "masculina",
};

export function changeCatDraft(
  draft: CatDraft,
  changes: Partial<CatDraft>,
): CatDraft {
  const next = { ...draft, ...changes };
  if (changes.voice) return { ...next, hasChosenVoice: true };
  if (changes.sex && !draft.hasChosenVoice) {
    return { ...next, voice: SUGGESTED_VOICE[changes.sex] };
  }
  return next;
}
