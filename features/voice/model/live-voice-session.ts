import { SentenceReader } from "./speech-text";

export type VoicePhase =
  "listening" | "hearing" | "transcribing" | "thinking" | "speaking" | "paused";

export interface VoiceState {
  phase: VoicePhase;
  /** What the person said last. */
  heard: string;
  reply: string;
  /** Something the person should know, such as an error. */
  notice: string | null;
}

export type ReplyResult =
  { success: true } | { success: false; message: string };

export interface ListenOptions {
  signal: AbortSignal;
  /** Aborted when the person taps to say that they are done talking. */
  finish: AbortSignal;
  onSpeechStart: () => void;
  /** What seemed a voice was only noise, and the microphone is still open. */
  onNoise: () => void;
  /** Everything understood so far, while the person is still talking. */
  onText?: (text: string) => void;
}

export interface VoiceSessionDeps {
  /** Resolves with one spoken turn, or null when nobody talked for a while. */
  listen: (options: ListenOptions) => Promise<Int16Array | null>;
  transcribe: (audio: Int16Array, signal: AbortSignal) => Promise<string>;
  /**
   * Calls `onText` with the whole answer so far as it is written. After
   * `onCompose` the opening is said, and the answer waits until it is complete.
   */
  reply: (
    text: string,
    signal: AbortSignal,
    onText: (text: string) => void,
    onCompose: (opening: string) => void,
  ) => Promise<ReplyResult>;
  /** Called as soon as a sentence is written, before its turn to be said. */
  prepareSpeech?: (sentence: string) => void;
  /**
   * Resolves when the sentence ends or is cut short by `stopSpeaking`, and
   * rejects when it could not be said aloud.
   */
  speak: (sentence: string) => Promise<void>;
  stopSpeaking: () => void;
  onChange: (state: VoiceState) => void;
}

export const NOTICES = {
  idle: "Parei de ouvir, porque ficou um tempo em silêncio.",
  unclear: "Não entendi. Pode falar de novo?",
  microphone: "Não consegui usar o microfone.",
  transcription: "Não consegui entender o áudio.",
  reply: "Não consegui responder agora.",
  lightListening: "Pouca memória livre. Posso entender um pouco pior.",
  speech: "Não consegui falar em voz alta. O texto ficou na tela.",
} as const;

/**
 * The live conversation: listens, understands, answers aloud and listens again.
 * The microphone stays closed while the cat talks, so it never hears itself.
 */
export class LiveVoiceSession {
  private state: VoiceState = {
    phase: "paused",
    heard: "",
    reply: "",
    notice: null,
  };
  private run: AbortController | null = null;
  private turn: AbortController | null = null;
  private finish: AbortController | null = null;

  constructor(private readonly deps: VoiceSessionDeps) {}

  getState(): VoiceState {
    return this.state;
  }

  /** `opening` is said aloud before the first turn. */
  start(opening?: string, notice: string | null = null): void {
    if (this.run) return;
    const run = new AbortController();
    this.run = run;
    void this.loop(run.signal, opening, notice);
  }

  /** Closes the microphone and stops the voice until `start`. */
  pause(notice: string | null = null): void {
    if (!this.run) return;
    this.run.abort();
    this.run = null;
    this.turn?.abort();
    this.deps.stopSpeaking();
    this.update({ phase: "paused", notice });
  }

  /** Cuts the answer short and goes back to listening. */
  interrupt(): void {
    this.turn?.abort();
    this.deps.stopSpeaking();
  }

  /** Sends what was said without waiting for the silence. */
  finishTurn(): void {
    this.finish?.abort();
  }

  private update(change: Partial<VoiceState>): void {
    this.state = { ...this.state, ...change };
    this.deps.onChange(this.state);
  }

  private async loop(
    signal: AbortSignal,
    opening: string | undefined,
    notice: string | null,
  ): Promise<void> {
    if (opening) {
      this.update({ phase: "speaking", reply: opening, notice: null });
      const spoken = await this.speak(opening);
      if (signal.aborted) return;
      if (!spoken) return this.pause(NOTICES.speech);
    }

    while (!signal.aborted) {
      this.update({ phase: "listening", notice });

      const audio = await this.listen(signal);
      if (signal.aborted) return;
      if (audio === "failed") return this.pause(NOTICES.microphone);
      if (!audio) return this.pause(NOTICES.idle);

      this.update({ phase: "transcribing", notice: null });
      const text = await this.transcribe(audio, signal);
      if (signal.aborted) return;
      if (text === null) return this.pause(NOTICES.transcription);
      if (!text) {
        notice = NOTICES.unclear;
        continue;
      }

      notice = null;
      const problem = await this.answer(text);
      if (signal.aborted) return;
      if (problem) return this.pause(problem);
    }
  }

  private async listen(
    signal: AbortSignal,
  ): Promise<Int16Array | null | "failed"> {
    const finish = new AbortController();
    this.finish = finish;
    const { heard, reply } = this.state;
    try {
      return await this.deps.listen({
        signal,
        finish: finish.signal,
        onSpeechStart: () => {
          if (!signal.aborted) this.update({ phase: "hearing", notice: null });
        },
        onNoise: () => {
          if (!signal.aborted)
            this.update({ phase: "listening", heard, reply });
        },
        onText: (text) => {
          if (!signal.aborted) this.update({ heard: text, reply: "" });
        },
      });
    } catch {
      return "failed";
    } finally {
      if (this.finish === finish) this.finish = null;
    }
  }

  private async transcribe(
    audio: Int16Array,
    signal: AbortSignal,
  ): Promise<string | null> {
    try {
      return await this.deps.transcribe(audio, signal);
    } catch {
      return null;
    }
  }

  private async speak(sentence: string): Promise<boolean> {
    try {
      await this.deps.speak(sentence);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Speaks each sentence as soon as it is written, or everything at the end
   * after an opening. Returns what went wrong.
   */
  private async answer(text: string): Promise<string | null> {
    const turn = new AbortController();
    this.turn = turn;
    this.update({ phase: "thinking", heard: text, reply: "" });

    const reader = new SentenceReader();
    let written = "";
    let speech = Promise.resolve();
    let isMute = false;
    let isComposing = false;
    const say = (sentences: string[]) => {
      for (const sentence of sentences) {
        this.deps.prepareSpeech?.(sentence);
        speech = speech.then(async () => {
          if (turn.signal.aborted || isMute) return;
          this.update({ phase: "speaking" });
          isMute = !(await this.speak(sentence));
          // The rest of the answer is still being written.
          if ((isMute || isComposing) && !turn.signal.aborted)
            this.update({ phase: "thinking" });
        });
      }
    };

    let result: ReplyResult;
    try {
      result = await this.deps.reply(
        text,
        turn.signal,
        (reply) => {
          if (turn.signal.aborted) return;
          written = reply;
          if (isComposing) return;
          this.update({ reply });
          say(reader.read(reply));
        },
        (opening) => {
          if (turn.signal.aborted) return;
          isComposing = true;
          this.update({ reply: opening });
          say([opening]);
        },
      );
    } catch {
      result = { success: false, message: NOTICES.reply };
    }

    const wasComposing = isComposing;
    isComposing = false;
    if (!turn.signal.aborted) {
      if (wasComposing && written) this.update({ reply: written });
      say(reader.finish(written));
    }
    await speech;

    if (this.turn === turn) this.turn = null;
    if (turn.signal.aborted) return null;
    if (!result.success) return result.message;
    return isMute ? NOTICES.speech : null;
  }
}
