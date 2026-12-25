import type { ChatMessage } from "@/database/chat/types";
import type { ChatActivity } from "@/features/chat/components/chat-cat";
import type {
  VoicePhase,
  VoiceState,
} from "@/features/voice/model/live-voice-session";

/** What the cat of the chat does during a voice conversation. */
export const CALL_ACTIVITIES: Record<VoicePhase, ChatActivity> = {
  listening: "listening",
  hearing: "listening",
  transcribing: "thinking",
  thinking: "thinking",
  speaking: "speaking",
  paused: "resting",
};

/** The message that the person has not finished saying. */
export const HEARD_ID = "voice-heard";

/**
 * What is being said in the voice conversation and is not in `stored` yet: a
 * message is only stored when it is whole.
 */
export function spokenMessages(
  stored: readonly ChatMessage[],
  { phase, heard, reply }: Pick<VoiceState, "phase" | "heard" | "reply">,
): ChatMessage[] {
  const last = stored.at(-1);
  const createdAt = new Date().toISOString();
  if (phase === "hearing" || phase === "transcribing") {
    const lastSaid = stored.findLast(({ role }) => role === "user");
    // Until the first word, `heard` is still what was said before
    if (!heard || heard === lastSaid?.content) return [];
    return [{ id: HEARD_ID, role: "user", content: heard, createdAt }];
  }
  if (!reply || last?.role !== "user") return [];
  return [
    {
      id: "voice-reply",
      role: "assistant",
      content: reply,
      createdAt,
      _isStreaming: true,
    },
  ];
}
