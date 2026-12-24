import { cleanTranscript } from "@/features/voice/model/speech-text";
import { getActiveContext } from "@/shared/ai/stt";

export async function transcribeTurn(
  audio: Int16Array,
  signal: AbortSignal,
): Promise<string> {
  const context = getActiveContext();
  if (!context.success) throw new Error(context.error.message);

  const job = context.data.transcribeData(audio.buffer as ArrayBuffer, {
    language: "pt",
  });
  const stop = () => void job.stop();
  signal.addEventListener("abort", stop);
  try {
    const { result } = await job.promise;
    return cleanTranscript(result ?? "");
  } finally {
    signal.removeEventListener("abort", stop);
  }
}
