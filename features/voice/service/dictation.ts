import { FRAME_MS, frameLevel } from "@/features/voice/model/turn-detector";
import {
  joinFrames,
  openMicrophone,
} from "@/features/voice/service/microphone";
import { transcribeTurn } from "@/features/voice/service/transcriber";
import { loadListening, releaseListening } from "@/shared/ai/speech";
import type { Result } from "@/shared/utils/app-error";

/** The model hears short pieces better, and with less memory. */
const PIECE_FRAMES = 20_000 / FRAME_MS;
/** A piece ends at the quietest moment of its last seconds, not in a word. */
const CUT_WINDOW_FRAMES = 6_000 / FRAME_MS;

export interface Dictation {
  /** Closes the microphone and resolves with everything that was said. */
  finish: () => Promise<string>;
  cancel: () => void;
}

function quietestFrame(frames: readonly Int16Array[]): number {
  let quietest = frames.length - CUT_WINDOW_FRAMES;
  for (let i = quietest; i < frames.length; i++) {
    if (frameLevel(frames[i]) < frameLevel(frames[quietest])) quietest = i;
  }
  return quietest;
}

/**
 * Records until `finish`, however long. The model is opened while the person
 * talks, so nothing is lost, and the audio stays in memory only.
 */
export async function startDictation(
  openAudio = openMicrophone,
): Promise<{ loaded: Promise<Result<unknown>>; dictation: Dictation }> {
  const stop = new AbortController();
  let frames: Int16Array[] = [];
  const pieces: string[] = [];

  const close = await openAudio((frame) => {
    frames.push(frame);
    if (frames.length < PIECE_FRAMES) return;
    const cut = quietestFrame(frames);
    understand(frames.slice(0, cut));
    frames = frames.slice(cut);
  });

  const loaded = loadListening();
  /** One piece at a time, in order. */
  let work: Promise<void> = loaded.then((result) => {
    if (!result.success) throw new Error(result.error.message);
  });
  const understand = (piece: Int16Array[]) => {
    work = work.then(async () => {
      if (stop.signal.aborted) return;
      const text = await transcribeTurn(joinFrames(piece), stop.signal);
      if (text) pieces.push(text);
    });
    // `finish` tells what went wrong
    work.catch(() => {});
  };
  work.catch(() => {});

  return {
    loaded,
    dictation: {
      async finish() {
        close();
        understand(frames);
        try {
          await work;
          return pieces.join(" ");
        } finally {
          void releaseListening();
        }
      },
      cancel() {
        close();
        stop.abort();
        void releaseListening();
      },
    },
  };
}
