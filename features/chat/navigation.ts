import { router, type Href } from "expo-router";

/** `dismissTo` only works from above the tabs: from a tab it does nothing. */
function openTab(href: Href) {
  if (router.canDismiss()) router.dismissTo(href);
  else router.navigate(href);
}

/**
 * The chat is a tab that stays mounted, so each request carries its own time:
 * asking twice for the same conversation still counts as a new request.
 */
export function openConversation(conversationId: string) {
  openTab({
    pathname: "/conversar",
    params: { conversationId, openedAt: String(Date.now()), pergunta: "" },
  });
}

export function startConversation() {
  openTab({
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

/** The only list of past conversations. */
export function openConversations() {
  openTab("/conversas");
}

/** Back to where the conversation was opened, or to the list after a link. */
export function leaveConversation() {
  if (router.canGoBack()) router.back();
  else openConversations();
}
