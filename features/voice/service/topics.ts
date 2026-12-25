import chatState$ from "@/database/chat";
import type { ChatConversation, ChatMessage } from "@/database/chat/types";
import memoryState$ from "@/database/memory";
import { isOnlyConversation } from "@/features/chat/model/app-action";
import {
  chooseOpening,
  withUsedOpening,
  type Opening,
} from "@/features/voice/model/openings";
import { invitesQuestion } from "@/features/voice/model/proactive";
import { bringsUpTopics } from "@/features/voice/service/voice-choice";
import { getMemoryStatus, listMemories } from "@/shared/memory";
import { getProfile } from "@/shared/profile";

const HELP_MS = 7 * 86_400_000;
const MIN_WORDS = 3;

/** Dates read back from the storage are not text anymore. */
const timeOf = (date: string | Date | undefined): number =>
  date ? new Date(date).getTime() : 0;

const hadHelp = ({ messages }: ChatConversation): boolean =>
  messages.some(
    ({ helpRisk, createdAt }) =>
      !!helpRisk && Date.now() - timeOf(createdAt) < HELP_MS,
  );

/** The last thing the person told, and not something they asked for. */
function lastTold(conversation: ChatConversation | undefined) {
  const isTold = (message: ChatMessage) =>
    message.role === "user" &&
    message.content.trim().split(/\s+/).length >= MIN_WORDS &&
    invitesQuestion(message.content) &&
    isOnlyConversation([message], conversation!.id);
  const message = conversation?.messages.findLast(isTold);
  if (!message) return undefined;
  const sentences = message.content.split(/(?<=[.!?…])\s+/);
  const text = sentences.findLast(
    (sentence) => sentence.split(/\s+/).length >= MIN_WORDS,
  );
  return { id: message.id, text: text ?? message.content };
}

/** What the cat says as the call opens. Null when the person turned it off. */
export function findOpening(
  conversationId: string | null,
  question?: string,
): Opening | null {
  if (!bringsUpTopics() && !question) return null;
  const conversations = chatState$.conversations.peek() ?? {};
  const opened = conversationId ? conversations[conversationId] : undefined;
  const last = Object.values(conversations).reduce<
    ChatConversation | undefined
  >((latest, other) => {
    const time = (one?: ChatConversation) =>
      timeOf(one?.updatedAt ?? one?.createdAt);
    return time(other) > time(latest) ? other : latest;
  }, undefined);
  const { name, goals = [] } = getProfile();
  return chooseOpening({
    question,
    name,
    hadHelp: [opened, last].some((one) => !!one && hadHelp(one)),
    lastSaid: lastTold(opened),
    pinned:
      getMemoryStatus() === "on"
        ? listMemories().filter(({ pinned }) => pinned)
        : [],
    goals,
    used: memoryState$.openings.peek() ?? [],
  });
}

export const nudgeCounts = () => memoryState$.nudges.get();

export function countNudge(result: "answered" | "ignored" | "cut"): void {
  const counts = memoryState$.nudges.peek() ?? {
    since: Date.now(),
    answered: 0,
    ignored: 0,
    cut: 0,
  };
  memoryState$.nudges.set({ ...counts, [result]: counts[result] + 1 });
}

/** Call it when the opening begins to be heard. */
export function rememberOpening(opening: Opening): void {
  memoryState$.openings.set(
    withUsedOpening(memoryState$.openings.peek() ?? [], opening),
  );
}
