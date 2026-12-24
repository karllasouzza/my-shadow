/** The voices that the cat can have. */
export type VoiceId = "feminina" | "masculina";

export interface SampleState {
  playing: VoiceId | null;
  hasFailed: boolean;
}

interface SamplePlayerDeps {
  /** Resolves when the sample ends or is stopped. Rejects without sound. */
  play: (voice: VoiceId) => Promise<void>;
  stop: () => void;
  onChange: (state: SampleState) => void;
}

/** Plays one sample at a time: a tap on another voice takes its place. */
export class SamplePlayer {
  private playing: VoiceId | null = null;
  private turn = 0;

  constructor(private readonly deps: SamplePlayerDeps) {}

  /** Plays the voice, or stops it if it is the one playing. */
  async toggle(voice: VoiceId): Promise<void> {
    const wasPlaying = this.playing;
    this.stop();
    if (wasPlaying === voice) return;

    const turn = this.turn;
    this.update(voice);
    let hasFailed = false;
    try {
      await this.deps.play(voice);
    } catch {
      hasFailed = true;
    }
    // Another tap may have started or stopped a sample in the meantime.
    if (turn === this.turn) this.update(null, hasFailed);
  }

  stop(): void {
    this.turn += 1;
    if (!this.playing) return;
    this.deps.stop();
    this.update(null);
  }

  private update(playing: VoiceId | null, hasFailed = false): void {
    this.playing = playing;
    this.deps.onChange({ playing, hasFailed });
  }
}
