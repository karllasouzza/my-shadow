import type {
  LiveVoice,
  LiveVoiceOptions,
} from "@/features/voice/view-model/use-live-voice";
import { useSyncExternalStore } from "react";

export type VoiceCallOptions = Omit<LiveVoiceOptions, "onEnd" | "onSilence">;

interface VoiceCall {
  /** From when it opens until it ends, also while it is paused. */
  isActive: boolean;
  /** Changes with each call, so that none inherits from the last one. */
  key: number;
  options: VoiceCallOptions;
  /** Null until the first render of the call. */
  voice: LiveVoice | null;
  /** The last call ended by itself, and the person was not told yet. */
  hasEndedInSilence: boolean;
}

let call: VoiceCall = {
  isActive: false,
  key: 0,
  options: { conversationId: null },
  voice: null,
  hasEndedInSilence: false,
};
const listeners = new Set<() => void>();

function update(change: Partial<VoiceCall>): void {
  call = { ...call, ...change };
  for (const listener of listeners) listener();
}

/** The only voice conversation of the app. It goes on outside its screen. */
export const getVoiceCall = (): VoiceCall => call;

/** Goes back to the call in progress, unless it is about something else. */
export function openVoiceCall(options: VoiceCallOptions): void {
  const { conversationId, question } = options;
  const current =
    call.voice?.getConversationId() ?? call.options.conversationId;
  const isSame =
    (!conversationId || conversationId === current) &&
    (!question || question === call.options.question);
  if (call.isActive && isSame) return;
  update({
    isActive: true,
    key: call.key + 1,
    options,
    voice: null,
    hasEndedInSilence: false,
  });
}

export function endVoiceCall(): void {
  if (!call.isActive) return;
  // Kept for the screen, which goes on to what was said
  const conversationId =
    call.voice?.getConversationId() ?? call.options.conversationId;
  update({ isActive: false, options: { conversationId }, voice: null });
}

/** Nothing happened for a while. */
export function endSilentCall(): void {
  if (!call.isActive) return;
  endVoiceCall();
  update({ hasEndedInSilence: true });
}

export const forgetSilence = () => update({ hasEndedInSilence: false });

/** Only for the component that runs the call. */
export function publishVoice(key: number, voice: LiveVoice): void {
  if (call.isActive && key === call.key) update({ voice });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useVoiceCall = (): VoiceCall =>
  useSyncExternalStore(subscribe, getVoiceCall, getVoiceCall);
