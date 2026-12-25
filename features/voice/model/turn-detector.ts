export const SAMPLE_RATE = 16_000;
export const FRAME_MS = 100;
/** How much more has to be said before the text on the screen is renewed. */
export const LIVE_FRAMES = 800 / FRAME_MS;

/**
 * With the echo taken out, a voice reaches 0.003 to 0.027 and the room 0.002.
 * What is left of the cat's own voice rarely passes this.
 */
export const MIN_THRESHOLD = 0.005;
const MAX_THRESHOLD = 0.08;
/** How much louder than the room a voice has to be. */
const NOISE_RATIO = 3;
const NOISE_WINDOW_FRAMES = 3_000 / FRAME_MS;

const START_FRAMES = 200 / FRAME_MS;
/** A silence this long may be the end, so it is time to start transcribing. */
const PAUSE_FRAMES = 300 / FRAME_MS;
const FINISHED_SILENCE_FRAMES = 700 / FRAME_MS;
const END_SILENCE_FRAMES = 1_200 / FRAME_MS;
/** A sound this long without a gap or a change is a machine, not a voice. */
const STEADY_FRAMES = 2_500 / FRAME_MS;
const STEADY_RATIO = 0.5;
/** How much louder than a noise like that a voice has to be. */
const STEADY_NOISE_RATIO = 1.5;
/** Whisper reads at most 30 seconds at a time. */
const MAX_TURN_FRAMES = 28_000 / FRAME_MS;

export type TurnEvent =
  | "speech-start"
  | "pause"
  | "resume"
  | "speech-end"
  /** The turn was only noise, and there is nothing to understand. */
  | "noise"
  | null;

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
  /** A loud noise that never stops, such as a hair dryer. */
  private steadyNoise = 0;

  /** `roomNoise` is what an earlier detector heard in the same room. */
  constructor(roomNoise?: number) {
    if (roomNoise === undefined) return;
    this.levels.push(roomNoise);
    this.steadyNoise = roomNoise;
  }

  get roomNoise(): number {
    return Math.min(...this.levels);
  }

  get isLoud(): boolean {
    return this.loudFrames > 0;
  }

  /** What was said before this pause is a whole sentence, so wait less. */
  finishSooner(): void {
    if (this.quietFrames >= PAUSE_FRAMES) this.soundsFinished = true;
  }

  push(level: number): TurnEvent {
    this.levels.push(level);
    if (this.levels.length > NOISE_WINDOW_FRAMES) this.levels.shift();

    if (level < this.steadyNoise * STEADY_RATIO) this.steadyNoise = 0;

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
    if (this.isSteady()) {
      this.levels.splice(0, this.levels.length - STEADY_FRAMES);
      this.steadyNoise = Math.max(...this.levels);
      this.speaking = false;
      this.loudFrames = 0;
      // A machine that started after the person spoke only ends the turn
      return this.turnFrames > STEADY_FRAMES * 1.2 ? "speech-end" : "noise";
    }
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

  private isSteady(): boolean {
    if (this.turnFrames < STEADY_FRAMES) return false;
    const sound = this.levels.slice(-STEADY_FRAMES);
    return Math.min(...sound) > Math.max(...sound) * STEADY_RATIO;
  }

  private threshold(): number {
    return Math.max(
      this.steadyNoise * STEADY_NOISE_RATIO,
      Math.min(
        MAX_THRESHOLD,
        Math.max(MIN_THRESHOLD, this.roomNoise * NOISE_RATIO),
      ),
    );
  }
}
