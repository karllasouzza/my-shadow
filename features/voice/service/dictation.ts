import {
  FRAME_MS,
  LIVE_FRAMES,
  frameLevel,
} from "@/features/voice/model/turn-detector";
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
 * talks, so nothing is lost, and the audio stays in memory only. `onText` gets
 * everything understood so far, while the person talks.
 */
export async function startDictation(
  onText: (text: string) => void,
  openAudio = openMicrophone,
): Promise<{ loaded: Promise<Result<unknown>>; dictation: Dictation }> {
  const stop = new AbortController();
  let frames: Int16Array[] = [];
  const pieces: string[] = [];
  let canShow = false;
  let shownFrames = 0;

  const close = await openAudio((frame) => {
    frames.push(frame);
    if (frames.length < PIECE_FRAMES) {
      if (canShow && frames.length - shownFrames >= LIVE_FRAMES) show();
      return;
    }
    const cut = quietestFrame(frames);
    understand(frames.slice(0, cut));
    frames = frames.slice(cut);
    shownFrames = 0;
  });

  const loaded = loadListening();
  /** One piece at a time, in order. */
  let work: Promise<void> = loaded.then((result) => {
    if (!result.success) throw new Error(result.error.message);
    // Whisper is too slow to follow the person
    canShow = result.data === "full";
  });
  /** Only for the screen: the whole piece is understood later. */
  const show = () => {
    canShow = false;
    shownFrames = frames.length;
    const audio = joinFrames(frames);
    work = work.then(async () => {
      try {
        if (stop.signal.aborted) return;
        const text = await transcribeTurn(audio, stop.signal);
        if (!stop.signal.aborted) {
          onText([...pieces, text].filter(Boolean).join(" "));
        }
      } catch {
        // The piece tells what went wrong
      } finally {
        canShow = true;
      }
    });
    work.catch(() => {});
  };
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
