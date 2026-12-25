import profile$, { isProfilePersisted } from "@/database/profile";
import type { Cat, Profile, Treatment } from "@/database/profile/types";
import { LOOK_IDS } from "./looks";

export const MAX_NAME_LENGTH = 30;
export const MAX_CAT_NAME_LENGTH = 20;
export const MAX_OCCUPATION_LENGTH = 80;
export const MAX_GOALS = 3;

/** What the person may want more of. The text goes to the model as it is. */
export const GOALS = [
  "ler",
  "estudar",
  "aprender um idioma",
  "dormir melhor",
  "me mexer",
  "menos celular",
  "criar coisas",
  "ver mais gente",
  "me organizar",
] as const;

export const canSaveProfile = isProfilePersisted;

/** Reacts to changes when read inside `useValue` or `observer`. */
export function getProfile(): Profile {
  const { name, treatment, occupation, goals, cat } = profile$.get() ?? {};
  return { name, treatment, occupation, goals, cat };
}

/** Whether the person told nothing about themselves. The cat does not count. */
export function isProfileEmpty(profile: Profile = getProfile()): boolean {
  const { name, treatment, occupation, goals } = profile;
  return !name && !treatment && !occupation && !goals?.length;
}

type ChangeListener = () => void;
const changeListeners = new Set<ChangeListener>();

/**
 * Tells when something the model may have read was changed or erased, so that
 * its KV caches can be erased too. Returns the unsubscribe function.
 */
export function onProfileChanged(listener: ChangeListener): () => void {
  changeListeners.add(listener);
  return () => void changeListeners.delete(listener);
}

/** One line, because a line break could look like another instruction. */
const clean = (text: string | undefined, max: number): string | undefined =>
  text?.replace(/\s+/g, " ").trim().slice(0, max).trim() || undefined;

const TREATMENTS: readonly Treatment[] = ["feminine", "masculine", "neutral"];

function sanitizeCat(cat: Cat | undefined): Cat | undefined {
  const name = clean(cat?.name, MAX_CAT_NAME_LENGTH);
  const sex = (["female", "male"] as const).find((sex) => sex === cat?.sex);
  const look = LOOK_IDS.find((id) => id === cat?.look);
  return name || sex || look ? { name, sex, look } : undefined;
}

function sanitize(profile: Profile): Profile {
  const { name, treatment, occupation, goals, cat } = profile;
  const known = GOALS.filter((goal) => goals?.includes(goal));
  return {
    name: clean(name, MAX_NAME_LENGTH),
    treatment: TREATMENTS.find((option) => option === treatment),
    occupation: clean(occupation, MAX_OCCUPATION_LENGTH),
    goals: known.length > 0 ? known.slice(0, MAX_GOALS) : undefined,
    cat: sanitizeCat(cat),
  };
}

/** Changes only what is given; `undefined` erases that answer. */
export function saveProfile(changes: Profile): void {
  const before = getProfile();
  const after = sanitize({ ...before, ...changes });
  if (JSON.stringify(before) === JSON.stringify(after)) return;

  profile$.set(after);
  // The first answers replace nothing that the model could have read
  if (!isProfileEmpty(before) || before.cat)
    changeListeners.forEach((listen) => listen());
}

/** Erases what the person told about themselves. The cat keeps its name. */
export function clearProfile(): void {
  saveProfile({
    name: undefined,
    treatment: undefined,
    occupation: undefined,
    goals: undefined,
  });
}
