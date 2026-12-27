import {
  FRAME_MS,
  LIVE_FRAMES,
  SAMPLE_RATE,
  TurnDetector,
  frameLevel,
} from "@/features/voice/model/turn-detector";
import type { ListenOptions } from "@/features/voice/model/live-voice-session";
import { soundsFinished } from "@/features/voice/model/turn-end";
import AudioStream from "@fugood/react-native-audio-pcm-stream";

const FRAME_BYTES = (SAMPLE_RATE * 2 * FRAME_MS) / 1_000;
/** Kept from before the voice was noticed, so the first syllable is not lost. */
const LEAD_IN_FRAMES = 1_000 / FRAME_MS;
/** Android's MediaRecorder.AudioSource.VOICE_RECOGNITION. */
const VOICE_RECOGNITION = 6;
/** The one where Android takes the sound of the phone itself out. */
const VOICE_COMMUNICATION = 7;
/**
 * The native side frees the recorder on its own thread after the last read.
 * Opening it again before that would lose the new recorder.
 */
const RELEASE_MS = FRAME_MS * 3;

let released: Promise<void> = Promise.resolve();

function decodeFrame(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length - (binary.length % 2));
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

export function joinFrames(frames: readonly Int16Array[]): Int16Array {
  const total = frames.reduce((sum, frame) => sum + frame.length, 0);
  const joined = new Int16Array(total);
  let offset = 0;
  for (const frame of frames) {
    joined.set(frame, offset);
    offset += frame.length;
  }
  return joined;
}

export async function openMicrophone(
  onFrame: (frame: Int16Array) => void,
  cancelsEcho = false,
) {
  await released;
  await AudioStream.init({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    bitsPerSample: 16,
    audioSource: cancelsEcho ? VOICE_COMMUNICATION : VOICE_RECOGNITION,
    bufferSize: FRAME_BYTES,
    wavFile: "",
  });
  const subscription = AudioStream.on("data", (base64) =>
    onFrame(decodeFrame(base64)),
  );
  AudioStream.start();

  return () => {
    subscription.remove();
    void AudioStream.stop();
    released = new Promise((resolve) => setTimeout(resolve, RELEASE_MS));
  };
}

interface Guess {
  text: Promise<string>;
  /** Everything that was said until the pause. */
  isWhole: boolean;
}

/**
 * Records turns and understands them. The audio lives in memory only and is
 * never saved. While a pause goes on, what was said is already being
 * transcribed, so that no time is lost if the person is done.
 */
export function createEars(
  transcribe: (audio: Int16Array, signal: AbortSignal) => Promise<string>,
  onLevel: (level: number) => void,
  openAudio: (
    onFrame: (frame: Int16Array) => void,
  ) => Promise<() => void> = openMicrophone,
  isFinished = soundsFinished,
) {
  let roomNoise: number | undefined;
  let guess: Guess | null = null;
  /** The model hears one audio at a time, so a late guess would delay others. */
  let isGuessing = false;
  let closeAudio: (() => void) | null = null;
  let receive: ((frame: Int16Array) => void) | null = null;
  /** The person may start again before the next turn is ready to listen. */
  let between: Int16Array[] = [];

  let isMuted = false;
  let isOpening = false;
  /** What muting does to the turn being heard, if there is one. */
  let current: { mute: () => void; unmute: () => void } | null = null;

  const close = () => {
    closeAudio?.();
    closeAudio = null;
  };
  const closeWith = (signal: AbortSignal) => {
    signal.removeEventListener("abort", close);
    close();
  };
  const open = async (signal: AbortSignal) => {
    const isWanted = () => !isMuted && !signal.aborted;
    if (isOpening || !isWanted()) return;
    isOpening = true;
    try {
      // Muting and unmuting again can happen while it opens
      while (!closeAudio && isWanted()) {
        between = [];
        const stop = await openAudio((frame) => {
          if (signal.aborted) return;
          if (receive) receive(frame);
          else between = [...between, frame].slice(-LEAD_IN_FRAMES);
        });
        if (isWanted()) closeAudio = stop;
        else stop();
      }
    } finally {
      isOpening = false;
      // A new call may have tried to open while the old one was stopping.
      if (signal.aborted) current?.unmute();
    }
    // The conversation can also stop between two turns
    signal.addEventListener("abort", close, { once: true });
  };

  async function listen({
    signal,
    finish,
    onReady,
    onSpeechStart,
    onNoise,
    onText,
    onPause,
    onResume,
    keepOpen,
  }: ListenOptions): Promise<Int16Array | null> {
    if (signal.aborted) return null;
    const detector = new TurnDetector(roomNoise);
    let frames: Int16Array[] = [];
    let talking = false;
    let paused = false;
    /** What was understood until the last pause, and how much audio it covers. */
    let known = { text: "", frames: 0 };
    let shownFrames = 0;
    guess = null;
    let settle: (audio: Int16Array | null) => void = () => {};
    let fail: (error: unknown) => void = () => {};
    const turn = new Promise<Int16Array | null>((resolve, reject) => {
      settle = resolve;
      fail = reject;
    });

    const show = (text: string) => {
      if (talking && text) onText?.(text, joinFrames(frames));
    };

    /** Only for the screen: the turn is understood as a whole at its end. */
    const startLiveText = () => {
      isGuessing = true;
      shownFrames = frames.length;
      const before = known;
      transcribe(joinFrames(frames.slice(before.frames)), signal)
        .then((text) => show(`${before.text} ${text}`.trim()))
        // The next one tries again
        .catch(() => {})
        .finally(() => {
          isGuessing = false;
          if (paused && talking) startGuess();
        });
    };

    const startGuess = () => {
      if (isGuessing) return;
      isGuessing = true;
      const count = frames.length;
      const current: Guess = {
        text: transcribe(joinFrames(frames), signal),
        isWhole: true,
      };
      guess = current;
      current.text
        .then((text) => {
          if (talking) known = { text, frames: count };
          show(text);
          if (current.isWhole && talking) onPause?.(text);
          if (current.isWhole && isFinished(text)) detector.finishSooner();
        })
        // The turn is transcribed again when it ends
        .catch(() => {})
        .finally(() => {
          isGuessing = false;
          if (paused && talking && !current.isWhole) startGuess();
        });
    };

    const end = (audio: Int16Array | null) => {
      talking = false;
      settle(audio);
    };

    let isReady = false;
    const ready = () => {
      if (!isReady) onReady?.();
      isReady = true;
    };

    receive = (frame) => {
      ready();
      const level = frameLevel(frame);
      onLevel(level);
      frames.push(frame);

      const event = detector.push(level);
      if (event === "speech-start") {
        talking = true;
        known = { text: "", frames: 0 };
        shownFrames = 0;
        onSpeechStart();
      } else if (event === "pause") {
        paused = true;
        startGuess();
      } else if (event === "resume") {
        paused = false;
        if (guess) guess.isWhole = false;
        onResume?.();
      } else if (event === "noise") {
        talking = false;
        guess = null;
        onNoise();
      } else if (event === "speech-end") {
        end(joinFrames(frames));
      } else if (!talking) {
        frames = frames.slice(-LEAD_IN_FRAMES);
      } else if (
        onText &&
        // Not at the edge of a pause, which would have to wait for it
        detector.isLoud &&
        !isGuessing &&
        frames.length - shownFrames >= LIVE_FRAMES
      ) {
        startLiveText();
      }
    };
    const onAbort = () => end(null);
    const onFinish = () => {
      if (talking) end(joinFrames(frames));
    };
    current = {
      // What was said before still counts
      mute: onFinish,
      unmute: () => void open(signal).catch(fail),
    };
    current.unmute();
    // Turned off by the person, it has nothing to wait for
    if (isMuted) ready();
    const missed = between;
    between = [];
    for (const frame of missed) receive?.(frame);
    signal.addEventListener("abort", onAbort);
    finish.addEventListener("abort", onFinish);
    if (signal.aborted) onAbort();

    try {
      return await turn;
    } finally {
      signal.removeEventListener("abort", onAbort);
      finish.removeEventListener("abort", onFinish);
      // A restart can replace this listener before its abort settles.
      if (current?.mute === onFinish) {
        receive = null;
        current = null;
        if (!keepOpen || signal.aborted) closeWith(signal);
        onLevel(0);
        if (!paused && guess) (guess as Guess).isWhole = false;
        roomNoise = detector.roomNoise;
      }
    }
  }

  return {
    listen,
    /** Muted, nothing is recorded, and the phone shows the microphone as off. */
    setMuted(value: boolean): void {
      isMuted = value;
      if (!value) return current?.unmute();
      close();
      onLevel(0);
      current?.mute();
    },
    /** Call it with the audio of the last turn. */
    async understand(audio: Int16Array, signal: AbortSignal): Promise<string> {
      const last = guess;
      guess = null;
      if (last?.isWhole) {
        try {
          return await last.text;
        } catch {
          // Transcribed again below
        }
      }
      return transcribe(audio, signal);
    },
  };
}
