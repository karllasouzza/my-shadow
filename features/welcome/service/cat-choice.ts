import { getVoice, setVoice } from "@/features/voice/service/voice-choice";
import { DEFAULT_CAT_NAME, getProfile, saveProfile } from "@/shared/profile";
import type { CatDraft } from "../model/cat-draft";

export function readCatDraft(): CatDraft {
  const { cat } = getProfile();
  return {
    name: cat?.name ?? DEFAULT_CAT_NAME,
    sex: cat?.sex,
    voice: getVoice(),
  };
}

/** Without a name it goes back to being the Sombra. */
export function saveCatDraft({ name, sex, voice }: CatDraft): void {
  saveProfile({ cat: { name, sex } });
  setVoice(voice);
}
