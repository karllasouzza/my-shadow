import userPreferencesState$ from "@/database/user-preferences/state";
import {
  deviceFiles,
  hasFileAccess,
  openFileAccessSettings,
} from "@/shared/device-files";

/** What the person turns on and off, instead of allowing it at each answer. */
export type Ability = "web" | "files" | "thinking";

const abilities$ = userPreferencesState$.abilities;

/** Reading files only exists on Android 11 or newer. */
export const hasAbility = (ability: Ability): boolean =>
  ability !== "files" || deviceFiles !== null;

/**
 * Off until the person turns it on. The access to files can also be taken back
 * in the Android settings, and then this is off too.
 */
export const isAbilityOn = (ability: Ability): boolean =>
  abilities$[ability].get() === true &&
  (ability !== "files" || hasFileAccess());

/**
 * Turning files on opens the Android settings when the access is missing, the
 * only place where it can be given. Resolves with how the ability ended up.
 */
export async function setAbility(
  ability: Ability,
  isOn: boolean,
): Promise<boolean> {
  const canTurnOn =
    ability !== "files" || hasFileAccess() || !isOn
      ? hasAbility(ability)
      : await openFileAccessSettings();
  abilities$[ability].set(isOn && canTurnOn);
  return isAbilityOn(ability);
}
