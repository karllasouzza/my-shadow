import type { VoicePhase } from "./live-voice-session";

export const END_AFTER_MS = 40_000;
/** The person asked the cat to only listen. */
export const QUIET_END_AFTER_MS = 3 * 60_000;
/** The call must not fall soon with someone in danger. */
const HELP_PAUSE_AFTER_MS = 3 * 60_000;
const HELP_END_AFTER_MS = 10 * 60_000;
export const COUNTDOWN_SECONDS = 10;

/** A sound that may be only noise holds the time, without starting it again. */
const CHECKING: readonly VoicePhase[] = ["hearing", "transcribing"];
/** Pausing is an action too, and so is going on after it. */
const ACTIONS: readonly VoicePhase[] = ["thinking", "speaking", "paused"];
const WAITING: readonly VoicePhase[] = ["listening", "paused"];

interface IdleClockDeps {
  hasHelp: () => boolean;
  isQuiet: () => boolean;
  /** Seconds until the call ends, or null while it is not about to. */
  onCountdown: (seconds: number | null) => void;
  /** Only with help on the screen, where the call pauses before it ends. */
  onPause: () => void;
  onEnd: () => void;
}

/**
 * The only clock of the silence. It runs while nothing happens, and by the time
 * of the phone, because a microphone that is off sends no frames to count.
 */
export class IdleClock {
  private phase: VoicePhase | null = null;
  /** Counted before the clock last stopped. */
  private elapsed = 0;
  private runningSince: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private countdown: number | null = null;

  constructor(private readonly deps: IdleClockDeps) {}

  /** Call it whenever the phase of the conversation may have changed. */
  follow(phase: VoicePhase): void {
    if (phase === this.phase) return;
    this.hold();
    if (ACTIONS.includes(phase) || this.phase === "paused") this.elapsed = 0;
    this.phase = phase;
    if (!CHECKING.includes(phase)) this.run();
  }

  /** The person touched something. */
  restart(): void {
    if (this.phase === null) return;
    this.hold();
    this.elapsed = 0;
    if (!CHECKING.includes(this.phase)) this.run();
  }

  stop(): void {
    this.hold();
    this.phase = null;
  }

  private hold(): void {
    clearTimeout(this.timer);
    if (this.runningSince !== null) {
      this.elapsed += Date.now() - this.runningSince;
    }
    this.runningSince = null;
  }

  private run(): void {
    if (this.phase === null || !WAITING.includes(this.phase)) {
      return this.show(null);
    }
    this.runningSince = Date.now();
    this.tick();
  }

  private tick(): void {
    const { deps } = this;
    const isPaused = this.phase === "paused";
    const pauses = deps.hasHelp() && !isPaused;
    const limit = deps.hasHelp()
      ? isPaused
        ? HELP_END_AFTER_MS
        : HELP_PAUSE_AFTER_MS
      : deps.isQuiet()
        ? QUIET_END_AFTER_MS
        : END_AFTER_MS;
    const left = limit - this.elapsed - (Date.now() - this.runningSince!);
    if (left <= 0) {
      if (pauses) return deps.onPause();
      this.show(0);
      this.stop();
      return deps.onEnd();
    }
    const beforeCountdown = left - COUNTDOWN_SECONDS * 1_000;
    const isCounting = !pauses && beforeCountdown <= 0;
    this.show(isCounting ? Math.ceil(left / 1_000) : null);
    this.timer = setTimeout(
      () => this.tick(),
      isCounting ? left % 1_000 || 1_000 : pauses ? left : beforeCountdown,
    );
  }

  private show(seconds: number | null): void {
    if (seconds === this.countdown) return;
    this.countdown = seconds;
    this.deps.onCountdown(seconds);
  }
}
