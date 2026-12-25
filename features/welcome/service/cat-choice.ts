import { getVoice, setVoice } from "@/features/voice/service/voice-choice";
import { Platform } from "react-native";
import { refreshWidgets } from "@/features/widgets/widget-task";
import {
  DEFAULT_CAT_NAME,
  getCat,
  getProfile,
  saveProfile,
} from "@/shared/profile";
import { updateAppIcon, updateSplash } from "./app-icon";
import type { CatDraft } from "../model/cat-draft";

export function readCatDraft(): CatDraft {
  const { cat } = getProfile();
  return {
    name: cat?.name ?? DEFAULT_CAT_NAME,
    sex: cat?.sex,
    look: getCat().look,
    voice: getVoice(),
  };
}

/** Without a name it goes back to being the Sombra. */
export function saveCatDraft({ name, sex, look, voice }: CatDraft): void {
  saveProfile({ cat: { name, sex, look } });
  setVoice(voice);
  // The cat is in them too
  void refreshWidgets().catch(() => {});
  updateSplash();
  if (Platform.OS === "ios") void updateAppIcon();
}
