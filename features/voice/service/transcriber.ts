import { cleanTranscript } from "@/features/voice/model/speech-text";
import { transcribe } from "@/shared/ai/speech";

export async function transcribeTurn(
  audio: Int16Array,
  signal: AbortSignal,
): Promise<string> {
  return cleanTranscript(await transcribe(audio, signal));
}
