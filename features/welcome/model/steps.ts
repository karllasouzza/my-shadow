export type Step =
  | "hello"
  | "name"
  | "treatment"
  | "about"
  | "cat"
  | "abilities"
  | "model"
  | "ready";

interface Situation {
  /** False for someone who already used the app before these questions. */
  isNew: boolean;
  /** Without encryption nothing personal is asked, because it is not kept. */
  canSaveProfile: boolean;
  needsModel: boolean;
}

export function welcomeSteps(situation: Situation): Step[] {
  const { isNew, canSaveProfile, needsModel } = situation;
  return [
    ...(isNew ? (["hello"] as const) : []),
    ...(canSaveProfile ? (["name", "treatment", "about", "cat"] as const) : []),
    "abilities",
    ...(needsModel ? (["model"] as const) : []),
    "ready",
  ];
}

/** "Passo 2 de 5", counting only the screens that ask something. */
export function stepLabel(steps: readonly Step[], step: Step): string | null {
  const questions: Step[] = steps.filter(
    (item) => item !== "hello" && item !== "ready",
  );
  const index = questions.indexOf(step);
  return index < 0 ? null : `Passo ${index + 1} de ${questions.length}`;
}

export type Invitation = "welcome" | "card" | "none";

interface Newcomer {
  hasBeenWelcomed: boolean;
  /** Conversations that did not open are not the same as having none. */
  canReadConversations: boolean;
  hasConversations: boolean;
  isProfileEmpty: boolean;
}

/** How Hoje asks about the person: whole screens only for who just arrived. */
export function invitationFor(person: Newcomer): Invitation {
  if (person.hasBeenWelcomed) return "none";
  if (person.canReadConversations && !person.hasConversations) return "welcome";
  return person.isProfileEmpty ? "card" : "none";
}
