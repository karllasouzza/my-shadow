import chatState$, { areChatsPersisted } from "@/database/chat";
import userPreferencesState$ from "@/database/user-preferences/state";
import { canSaveProfile, isProfileEmpty } from "@/shared/profile";
import { invitationFor, type Invitation } from "../model/steps";

/** Reacts to changes when read inside `useValue`. */
export function getInvitation(): Invitation {
  const invitation = invitationFor({
    hasBeenWelcomed: userPreferencesState$.hasBeenWelcomed.get() === true,
    canReadConversations: areChatsPersisted,
    hasConversations:
      Object.keys(chatState$.conversations.get() ?? {}).length > 0,
    isProfileEmpty: isProfileEmpty(),
  });
  return invitation === "card" && !canSaveProfile ? "none" : invitation;
}

/** Hoje does not ask again. The answers can still change in Sobre você. */
export function dismissInvitation(): void {
  userPreferencesState$.hasBeenWelcomed.set(true);
}
