import type { CatMood } from "@/components/cat/cat-portrait";
import type { VoicePhase } from "@/features/voice/model/live-voice-session";

/** What the cat does in each part of the conversation. */
export const PHASE_MOODS: Record<VoicePhase, CatMood> = {
  listening: "listening",
  hearing: "listening",
  transcribing: "thinking",
  thinking: "thinking",
  speaking: "speaking",
  paused: "resting",
};
