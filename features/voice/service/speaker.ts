import { getVoice, speakerOf } from "@/features/voice/service/voice-choice";
import { dropSound, play, stopSpeaking, synthesize } from "@/shared/ai/speech";

/** What the live conversation needs from any voice engine. */
export interface Speaker {
  /** Tells what comes next, so its sound can be ready in time. */
  prepare: (sentence: string) => void;
  /** Resolves when the sentence ends or is stopped. Rejects without sound. */
  speak: (
    sentence: string,
    /** It begins to be heard, and the words last for `spokenMs`. */
    onStart?: (spokenMs: number) => void,
  ) => Promise<void>;
  stop: () => void;
  /** The answer ended, so the next one may take the audio from other apps. */
  rest: () => void;
  /** Makes the sound of what may be said next, in place of the last one. */
  rehearse: (sentence: string) => void;
  /** What was rehearsed will not be said. */
  forget: () => void;
  /** Whether what was rehearsed can already be heard. */
  isRehearsed: () => boolean;
  /** Makes a sound that stays ready to be said many times. */
  record: (sentence: string) => Promise<void>;
  isRecorded: (sentence: string) => boolean;
}

/**
 * Sounds made before their turn. With only one, a short piece ends before the
 * next is ready. More than two did not help, and the text model waits for them.
 */
const AHEAD = 2;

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
  let rehearsal: (Line & { isReady: boolean }) | null = null;
  /** Of each voice, because the person may change it during the conversation. */
  const recorded = new Map<string, number>();
  const keyOf = (sentence: string) => `${speakerOf(getVoice())} ${sentence}`;

  const forget = () => {
    // The sound may still be in the making
    rehearsal?.sound
      ?.then((sound) => {
        if (sound !== null) dropSound(sound);
      })
      .catch(() => {});
    rehearsal = null;
  };

  const generate = (line: Line | undefined) => {
    if (!line || line.sound) return;
    line.sound = synthesize(line.sentence, speakerOf(getVoice()));
    // Whoever says the sentence handles the failure
    line.sound.catch(() => {});
  };

  const add = (sentence: string) => {
    const line: Line = { sentence, sound: null };
    const ready = recorded.get(keyOf(sentence));
    if (ready !== undefined) line.sound = Promise.resolve(ready);
    else if (rehearsal?.sentence === sentence) {
      line.sound = rehearsal.sound;
      rehearsal = null;
    }
    lines.push(line);
    return line;
  };

  return {
    prepare(sentence) {
      add(sentence);
      lines.slice(0, 1 + AHEAD).forEach(generate);
    },

    async speak(sentence, onStart) {
      const line =
        lines.find((other) => other.sentence === sentence) ?? add(sentence);
      generate(line);
      try {
        const sound = await line.sound;
        if (sound === null || !lines.includes(line)) return;
        const next = lines.indexOf(line) + 1;
        lines.slice(next, next + AHEAD).forEach(generate);

        const asked = Date.now();
        const playing = play(sound, isFirst, onStart);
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

    rehearse(sentence) {
      forget();
      const next = { sentence, sound: null, isReady: false };
      generate(next);
      (next as Line).sound
        ?.then((sound) => {
          next.isReady = sound !== null;
        })
        .catch(() => {});
      rehearsal = next;
    },

    forget,
    isRehearsed: () => rehearsal?.isReady ?? false,

    async record(sentence) {
      const key = keyOf(sentence);
      const sound = await synthesize(sentence, speakerOf(getVoice()), true);
      if (sound !== null) recorded.set(key, sound);
    },
    isRecorded: (sentence) => recorded.has(keyOf(sentence)),

    stop() {
      lines = [];
      forget();
      isFirst = true;
      stopSpeaking();
    },
  };
}
