import { router } from "expo-router";

/**
 * The chat is a tab that stays mounted, so each request carries its own time:
 * asking twice for the same conversation still counts as a new request.
 */
export function openConversation(conversationId: string) {
  router.dismissTo({
    pathname: "/conversar",
    params: { conversationId, openedAt: String(Date.now()), pergunta: "" },
  });
}

export function startConversation() {
  router.dismissTo({
    pathname: "/conversar",
    params: { conversationId: "", openedAt: String(Date.now()), pergunta: "" },
  });
}

export function startVoiceConversation(conversationId?: string | null) {
  router.push({
    pathname: "/falar",
    params: conversationId ? { conversationId } : {},
  });
}
