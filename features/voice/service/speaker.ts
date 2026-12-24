import { rankVoices } from "@/features/voice/model/pick-voice";
import { createSpeakAloud } from "@/features/voice/model/speak-aloud";
import * as Speech from "expo-speech";

/** Without a speech engine installed, Android never answers the voice list. */
const VOICES_TIMEOUT_MS = 8_000;

function wait<T>(ms: number, value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

async function findVoices(): Promise<string[]> {
  const voices = await Promise.race([
    Speech.getAvailableVoicesAsync().catch(() => []),
    wait(VOICES_TIMEOUT_MS, []),
  ]);
  return rankVoices(voices);
}

let endCurrent: (() => void) | null = null;

/** Resolves with false when the voice made no sound. */
function speakSentence(sentence: string, voice: string): Promise<boolean> {
  return new Promise((resolve) => {
    let started = false;
    const finish = (spoken: boolean) => {
      clearTimeout(timer);
      if (endCurrent === end) endCurrent = null;
      resolve(spoken);
    };
    const end = () => finish(true);
    // Some engines drop a sentence without saying so.
    const timer = setTimeout(
      () => {
        void Speech.stop();
        finish(started);
      },
      5_000 + sentence.length * 150,
    );
    endCurrent = end;

    Speech.speak(sentence, {
      voice,
      language: "pt-BR",
      onStart: () => {
        started = true;
      },
      onDone: end,
      onStopped: end,
      onError: () => finish(false),
    });
  });
}

function stopSpeaking(): void {
  void Speech.stop();
  endCurrent?.();
}

/** What the live conversation needs from any voice engine. */
export interface Speaker {
  /** Resolves when the sentence ends or is stopped. Rejects without sound. */
  speak: (sentence: string) => Promise<void>;
  stop: () => void;
}

/**
 * Uses the voices already on the phone, only those that work offline. This is
 * the one place to change when the app has its own voice. Resolves with null
 * when nothing can speak Portuguese.
 */
export async function prepareSpeaker(): Promise<Speaker | null> {
  const voices = await findVoices();
  if (voices.length === 0) return null;
  return { speak: createSpeakAloud(voices, speakSentence), stop: stopSpeaking };
}
