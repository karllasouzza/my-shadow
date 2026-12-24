export const SAMPLE_RATE = 16_000;
export const FRAME_MS = 100;

const MIN_THRESHOLD = 0.01;
const MAX_THRESHOLD = 0.08;
/** How much louder than the room a voice has to be. */
const NOISE_RATIO = 3;
const NOISE_WINDOW_FRAMES = 3_000 / FRAME_MS;

const START_FRAMES = 200 / FRAME_MS;
/** A silence this long may be the end, so it is time to start transcribing. */
const PAUSE_FRAMES = 300 / FRAME_MS;
const FINISHED_SILENCE_FRAMES = 700 / FRAME_MS;
const END_SILENCE_FRAMES = 1_200 / FRAME_MS;
/** Whisper reads at most 30 seconds at a time. */
const MAX_TURN_FRAMES = 28_000 / FRAME_MS;

export type TurnEvent =
  "speech-start" | "pause" | "resume" | "speech-end" | null;

/** Loudness of a frame of 16-bit audio, from 0 to 1. */
export function frameLevel(frame: Int16Array): number {
  if (frame.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) {
    const sample = frame[i] / 32_768;
    sum += sample * sample;
  }
  return Math.sqrt(sum / frame.length);
}

/**
 * Decides when someone starts and finishes talking. The quietest moment of the
 * last seconds is taken as the noise of the room, because speech has gaps and a
 * fan does not.
 */
export class TurnDetector {
  private readonly levels: number[] = [];
  private loudFrames = 0;
  private quietFrames = 0;
  private turnFrames = 0;
  private speaking = false;
  private soundsFinished = false;

  /** `roomNoise` is what an earlier detector heard in the same room. */
  constructor(roomNoise?: number) {
    if (roomNoise !== undefined) this.levels.push(roomNoise);
  }

  get roomNoise(): number {
    return Math.min(...this.levels);
  }

  /** What was said before this pause is a whole sentence, so wait less. */
  finishSooner(): void {
    if (this.quietFrames >= PAUSE_FRAMES) this.soundsFinished = true;
  }

  push(level: number): TurnEvent {
    this.levels.push(level);
    if (this.levels.length > NOISE_WINDOW_FRAMES) this.levels.shift();

    const loud = level > this.threshold();
    const wasPaused = this.quietFrames >= PAUSE_FRAMES;
    this.loudFrames = loud ? this.loudFrames + 1 : 0;
    this.quietFrames = loud ? 0 : this.quietFrames + 1;

    if (!this.speaking) {
      if (this.loudFrames < START_FRAMES) return null;
      this.speaking = true;
      this.turnFrames = this.loudFrames;
      return "speech-start";
    }

    this.turnFrames += 1;
    if (loud) this.soundsFinished = false;
    const silence = this.soundsFinished
      ? FINISHED_SILENCE_FRAMES
      : END_SILENCE_FRAMES;
    if (this.quietFrames < silence && this.turnFrames < MAX_TURN_FRAMES) {
      if (loud && wasPaused) return "resume";
      return this.quietFrames === PAUSE_FRAMES ? "pause" : null;
    }
    this.speaking = false;
    return "speech-end";
  }

  private threshold(): number {
    return Math.min(
      MAX_THRESHOLD,
      Math.max(MIN_THRESHOLD, this.roomNoise * NOISE_RATIO),
    );
  }
}
