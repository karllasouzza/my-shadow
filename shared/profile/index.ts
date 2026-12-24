export { agreeWith } from "./agreement";
export { DEFAULT_CAT_NAME, calledAsSombra, describeCat, getCat } from "./cat";
export { answerFromProfile, startWithProfile, withProfile } from "./prompt";
export {
  canSaveProfile,
  clearProfile,
  getProfile,
  GOALS,
  isProfileEmpty,
  MAX_CAT_NAME_LENGTH,
  MAX_GOALS,
  MAX_NAME_LENGTH,
  MAX_OCCUPATION_LENGTH,
  onProfileChanged,
  saveProfile,
} from "./store";
export type { Cat, CatSex, Profile, Treatment } from "@/database/profile/types";
