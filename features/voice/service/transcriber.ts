import { cleanTranscript } from "@/features/voice/model/speech-text";
import { soundsFinished } from "@/features/voice/model/turn-end";
import { hasReliablePeriods, transcribe } from "@/shared/ai/speech";

export async function transcribeTurn(
  audio: Int16Array,
  signal: AbortSignal,
): Promise<string> {
  return cleanTranscript(await transcribe(audio, signal));
}

/** Whether to wait less in silence before answering. */
export function isTurnFinished(text: string): boolean {
  return hasReliablePeriods() && soundsFinished(text);
}
