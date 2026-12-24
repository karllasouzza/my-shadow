export { agreeWith } from "./agreement";
export { answerFromProfile, startWithProfile, withProfile } from "./prompt";
export {
  canSaveProfile,
  clearProfile,
  getProfile,
  GOALS,
  isProfileEmpty,
  MAX_GOALS,
  MAX_NAME_LENGTH,
  MAX_OCCUPATION_LENGTH,
  onProfileChanged,
  saveProfile,
} from "./store";
export type { Profile, Treatment } from "@/database/profile/types";
