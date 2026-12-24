import { pickVoice } from "@/features/voice/model/pick-voice";
import * as Speech from "expo-speech";

/** Without a speech engine installed, Android never answers the voice list. */
const VOICES_TIMEOUT_MS = 4_000;

function wait<T>(ms: number, value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

export async function findVoice(): Promise<string | null> {
  const voices = await Promise.race([
    Speech.getAvailableVoicesAsync().catch(() => []),
    wait(VOICES_TIMEOUT_MS, []),
  ]);
  return pickVoice(voices);
}

let endCurrent: (() => void) | null = null;

export function speakSentence(sentence: string, voice: string): Promise<void> {
  return new Promise((resolve) => {
    const end = () => {
      clearTimeout(timer);
      if (endCurrent === end) endCurrent = null;
      resolve();
    };
    // Some engines drop a sentence without saying so.
    const timer = setTimeout(end, 5_000 + sentence.length * 150);
    endCurrent = end;

    Speech.speak(sentence, {
      voice,
      language: "pt-BR",
      onDone: end,
      onStopped: end,
      onError: end,
    });
  });
}

export function stopSpeaking(): void {
  void Speech.stop();
  endCurrent?.();
}
