import { getVoice, speakerOf } from "@/features/voice/service/voice-choice";
import { play, stopSpeaking, synthesize } from "@/shared/ai/speech";

/** What the live conversation needs from any voice engine. */
export interface Speaker {
  /** Tells what comes next, so its sound can be ready in time. */
  prepare: (sentence: string) => void;
  /** Resolves when the sentence ends or is stopped. Rejects without sound. */
  speak: (sentence: string) => Promise<void>;
  stop: () => void;
  /** The answer ended, so the next one may take the audio from other apps. */
  rest: () => void;
}

interface Line {
  sentence: string;
  /** Null when speech was stopped before the sound was ready. */
  sound: Promise<number | null> | null;
}

/**
 * `onLostAudio` is called when a call or another app takes the audio. `onSound`
 * tells, after a sentence, the time when it began to be heard.
 */
export function createSpeaker(
  onLostAudio: () => void,
  onSound?: (startedAt: number) => void,
): Speaker {
  /** The sentence being said and those after it, in order. */
  let lines: Line[] = [];
  let isFirst = true;

  const generate = (line: Line | undefined) => {
    if (!line || line.sound) return;
    line.sound = synthesize(line.sentence, speakerOf(getVoice()));
    // Whoever says the sentence handles the failure
    line.sound.catch(() => {});
  };

  const add = (sentence: string) => {
    const line: Line = { sentence, sound: null };
    lines.push(line);
    return line;
  };

  return {
    prepare(sentence) {
      add(sentence);
      // Only one ahead: the person may interrupt, and the text model waits
      lines.slice(0, 2).forEach(generate);
    },

    async speak(sentence) {
      const line =
        lines.find((other) => other.sentence === sentence) ?? add(sentence);
      generate(line);
      try {
        const sound = await line.sound;
        if (sound === null) return;
        generate(lines[lines.indexOf(line) + 1]);

        const asked = Date.now();
        const playing = play(sound, isFirst);
        isFirst = false;
        const { startMs, lostAudio } = await playing;
        if (startMs !== null) onSound?.(asked + startMs);
        if (lostAudio) return onLostAudio();
        const wasStopped = !lines.includes(line);
        if (startMs === null && !wasStopped) throw new Error("No sound");
      } finally {
        lines = lines.filter((other) => other !== line);
      }
    },

    rest: () => void (isFirst = true),

    stop() {
      lines = [];
      isFirst = true;
      stopSpeaking();
    },
  };
}
