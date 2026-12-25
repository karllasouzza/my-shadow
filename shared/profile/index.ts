export { agreeWith } from "./agreement";
export { DEFAULT_CAT_NAME, calledAsSombra, describeCat, getCat } from "./cat";
export { LOOK_IDS, LOOKS } from "./looks";
export {
  capitalize,
  startWithProfile,
  withProfile,
} from "./prompt";
export { answerFromProfile } from "./questions";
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
export type {
  Cat,
  CatLook,
  CatSex,
  Profile,
  Treatment,
} from "@/database/profile/types";
