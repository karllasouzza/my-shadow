import { webQuery } from "@/features/chat/model/web-request";
import { cleanTranscript } from "@/features/voice/model/speech-text";
import { soundsFinished } from "@/features/voice/model/turn-end";
import { hasReliablePeriods, transcribe } from "@/shared/ai/speech";

export async function transcribeTurn(
  audio: Int16Array,
  signal: AbortSignal,
): Promise<string> {
  return cleanTranscript(await transcribe(audio, signal));
}

const GIVES_UP = /^(n[aã]o|nada|deixa|esquece|cancela|para)(?!\p{L})/iu;

/** Whether `text` is what was missing in "Pesquisa na internet." */
export function completesSearch(before: string, text: string): boolean {
  return (
    webQuery(before) === "" && webQuery(text) === null && !GIVES_UP.test(text)
  );
}

/** Whether to wait less in silence before answering. */
export function isTurnFinished(text: string): boolean {
  // "Pesquisa na internet." still has to say what
  const isMissingSubject = webQuery(text) === "";
  return hasReliablePeriods() && soundsFinished(text) && !isMissingSubject;
}
