import { Captions, type Caption } from "./captions";
import { asksForPause, isInterruption } from "./interruption";
import { SentenceReader } from "./speech-text";

export type VoicePhase =
  "listening" | "hearing" | "transcribing" | "thinking" | "speaking" | "paused";

export interface VoiceState {
  phase: VoicePhase;
  /** What the person said last. */
  heard: string;
  reply: string;
  /** The part of the answer that is being said. */
  caption: Caption;
  /** Something the person should know, such as an error. */
  notice: string | null;
}

/** How something the cat brought up went. "cut" is by the words of the person. */
export type Told = "said" | "cut" | "failed";

export type ReplyResult =
  { success: true } | { success: false; message: string };

export interface ListenOptions {
  signal: AbortSignal;
  /** Aborted when the person taps to say that they are done talking. */
  finish: AbortSignal;
  onSpeechStart: () => void;
  /** What seemed a voice was only noise, and the microphone is still open. */
  onNoise: () => void;
  /** The microphone is open, and nothing said from now on is lost. */
  onReady?: () => void;
  /** Everything understood so far, while the person is still talking. */
  onText?: (text: string, audio: Int16Array) => void;
  /** Everything understood in a pause, which may be the end of the turn. */
  onPause?: (text: string) => void;
  /** It was not the end: the person is talking again. */
  onResume?: () => void;
  /** The microphone stays open after the turn, until `signal` aborts. */
  keepOpen?: boolean;
}

export interface VoiceSessionDeps {
  /** Resolves with one spoken turn, or null when `signal` aborts. */
  listen: (options: ListenOptions) => Promise<Int16Array | null>;
  transcribe: (audio: Int16Array, signal: AbortSignal) => Promise<string>;
  /**
   * Calls `onText` with the whole answer so far as it is written. `onWait`
   * takes something short to say at once, when the app goes to look for something.
   */
  reply: (
    text: string,
    signal: AbortSignal,
    onText: (text: string) => void,
    onWait: (opener: string) => void,
  ) => Promise<ReplyResult>;
  /**
   * Something short to say when nothing of the answer is written after a while.
   * Null to stay in silence.
   */
  lateOpener?: () => string | null;
  /** The person may be done with `text`, so its answer can begin in silence. */
  draftReply?: (text: string) => void;
  /** They were not done, or the conversation stopped. */
  dropDraft?: () => void;
  /** Called as soon as a sentence is written, before its turn to be said. */
  prepareSpeech?: (sentence: string) => void;
  /**
   * Resolves when the sentence ends or is cut short by `stopSpeaking`, and
   * rejects when it could not be said aloud. `onStart` is called when it begins
   * to be heard, with how long the words last.
   */
  speak: (
    sentence: string,
    onStart: (spokenMs: number) => void,
  ) => Promise<void>;
  stopSpeaking: () => void;
  /** Silences the voice, which can still go on from the same point. */
  holdSpeaking: () => void;
  resumeSpeaking: () => void;
  /** Turns the microphone off, or back on, in the middle of a turn. */
  pauseMicrophone: (isPaused: boolean) => void;
  /**
   * The microphone does not hear the cat. Then it stays open while she talks,
   * and the person interrupts her by talking.
   */
  overlap?: boolean;
  /** Whether `text` only says what was missing in the request `before`. */
  completes?: (before: string, text: string) => boolean;
  onChange: (state: VoiceState) => void;
}

export const NOTICES = {
  idle: "Parei de ouvir, porque ficou um tempo em silêncio.",
  unclear: "Não entendi. Pode falar de novo?",
  microphone: "Não consegui usar o microfone.",
  transcription: "Não consegui entender o áudio.",
  reply: "Não consegui responder agora.",
  lightListening: "Pouca memória livre. Posso entender um pouco pior.",
  asked: "Pausei. Toque em Continuar quando quiser.",
  speech: "Não consegui falar em voz alta. O texto ficou na tela.",
} as const;

/**
 * An answer usually has its first sentence by then. Once it is written, only the
 * sound is missing, and an opener would delay it.
 */
const LATE_MS = 2_000;
/** Who goes on this soon, and before any answer, had not finished talking. */
const SAME_TURN_MS = 2_000;

const joinTurns = (before: string, after: string): string =>
  `${before.replace(/[\s.!?…]+$/u, "")} ${after}`;

/** What the person said, or why the conversation has to stop. */
type Turn = { text: string } | { problem: string } | null;

/**
 * The live conversation: listens, understands, answers aloud and listens again.
 * Without `overlap` the microphone stays closed while the cat talks, so it never
 * hears itself.
 */
export class LiveVoiceSession {
  private state: VoiceState = {
    phase: "paused",
    heard: "",
    reply: "",
    caption: ["", ""],
    notice: null,
  };
  private readonly captions = new Captions((caption) =>
    this.update({ caption }),
  );
  private run: AbortController | null = null;
  private turn: AbortController | null = null;
  private finish: AbortController | null = null;
  /** Whether the session must undo its mute when listening starts again. */
  private isMicrophonePaused = false;
  /** When the last turn of the person ended. */
  private turnEnd = 0;
  /** Some of the answer was already heard, besides the opener. */
  private hasAnswered = false;
  /** What the person said in the last turn. */
  private last = "";
  /** This turn began right after the last one, with no answer in between. */
  private isSameTurn = false;
  /** Someone made a sound over the cat, and it is not clear yet what it was. */
  private isHeld = false;
  /** The person paused the cat in the middle of what she was saying. */
  private isSuspended = false;
  /** What the cat is saying in a silence of the person. */
  private nudging: Promise<Told> | null = null;
  /** What the cat was doing when she was silenced. */
  private talkPhase: "thinking" | "speaking" = "thinking";

  constructor(private readonly deps: VoiceSessionDeps) {}

  private get isTalking(): boolean {
    return this.turn !== null;
  }

  private pauseMicrophone(value: boolean): void {
    this.isMicrophonePaused = value;
    this.deps.pauseMicrophone(value);
  }

  getState(): VoiceState {
    return this.state;
  }

  /** `opening` is said aloud before the first turn. */
  start(
    opening?: string,
    notice: string | null = null,
    /** The opening begins to be heard. */
    onOpen?: () => void,
  ): void {
    if (this.run) return;
    const run = new AbortController();
    this.run = run;
    if (this.isMicrophonePaused) this.pauseMicrophone(false);
    void this.loop(run.signal, opening, notice, onOpen);
  }

  /**
   * Says `text` while the person is quiet. Without `overlap` the microphone
   * closes meanwhile.
   */
  async nudge(text: string, onStart: () => void): Promise<Told> {
    const run = this.run;
    if (!run || this.isTalking || this.state.phase !== "listening") {
      return "failed";
    }
    const { overlap } = this.deps;
    if (!overlap) this.pauseMicrophone(true);
    const nudging = this.tell(text, onStart);
    if (this.run !== run) return nudging;
    this.nudging = nudging;
    const told = await nudging;
    if (this.run !== run) return told;
    this.nudging = null;
    if (!overlap && !this.isSuspended) {
      this.pauseMicrophone(false);
      if (this.run === run) this.update({ phase: "listening" });
    }
    return told;
  }

  /**
   * Pauses the cat where she is, until `resume`. When she is not talking, it is
   * the same as `pause`.
   */
  suspend(notice: string | null = null): void {
    // What was just heard may still cancel what she was saying
    if (!this.isTalking || this.isHeld) return this.pause(notice);
    this.isSuspended = true;
    this.hold();
    this.pauseMicrophone(true);
    this.update({ phase: "paused", notice });
  }

  /** Goes on after `suspend`, or listens again after `pause`. */
  resume(): void {
    // Without `overlap` it opens only when she ends what she was bringing up
    const isAlone = this.deps.overlap || !this.nudging;
    if (isAlone || !this.isSuspended) this.pauseMicrophone(false);
    if (!this.isSuspended) return this.start();
    this.isSuspended = false;
    this.unhold();
    this.update({
      phase: this.isTalking ? this.talkPhase : "listening",
      notice: null,
    });
  }

  /** Whether `resume` still has something to go on with. */
  get canGoOn(): boolean {
    return this.isSuspended;
  }

  private hold(): void {
    this.deps.holdSpeaking();
    this.captions.hold();
  }

  private unhold(): void {
    this.deps.resumeSpeaking();
    this.captions.resume();
  }

  /** Closes the microphone and stops the voice until `start`. */
  pause(notice: string | null = null): void {
    if (!this.run) return;
    this.isSuspended = false;
    this.run.abort();
    this.run = null;
    this.nudging = null;
    this.deps.dropDraft?.();
    this.interrupt();
    this.turn = null;
    this.update({ phase: "paused", notice });
  }

  /** Cuts the answer short and goes back to listening. */
  interrupt(): void {
    this.isHeld = false;
    this.turn?.abort();
    this.captions.reset();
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
    onOpen?: () => void,
  ): Promise<void> {
    const { overlap } = this.deps;
    this.last = "";
    let next: Promise<Turn> | null = null;
    if (opening) {
      const opened = this.tell(opening, onOpen);
      if (overlap) next = this.hear(signal);
      const told = await opened;
      if (signal.aborted) return;
      if (told === "failed") return this.pause(NOTICES.speech);
    }

    while (!signal.aborted) {
      const turn: Turn = await (next ?? this.hear(signal, notice));
      next = null;
      // Its end would take the answer for what she was bringing up
      await this.nudging;
      if (signal.aborted || !turn) return;
      if ("problem" in turn) return this.pause(turn.problem);
      if (!turn.text) {
        notice = NOTICES.unclear;
        continue;
      }

      if (asksForPause(turn.text)) return this.pause(NOTICES.asked);

      notice = null;
      const text = this.joinToLast(turn.text);
      this.last = text;
      const answer = this.answer(text);
      if (overlap) next = this.hear(signal);
      const problem = await answer;
      if (signal.aborted) return;
      if (problem) return this.pause(problem);
    }
  }

  /** With what was said before, when `text` only goes on with it. */
  private joinToLast(text: string): string {
    const { last } = this;
    const goesOn = this.isSameTurn || this.deps.completes?.(last, text);
    return last && goesOn ? joinTurns(last, text) : text;
  }

  /** Says something that answers nothing, such as the opening. */
  private async tell(text: string, onStart?: () => void): Promise<Told> {
    const turn = new AbortController();
    this.turn = turn;
    this.hasAnswered = true;
    this.showTalk("speaking", { reply: text, notice: null });
    this.captions.reset();
    const pieces = new SentenceReader().finish(text);
    for (const piece of pieces) {
      this.deps.prepareSpeech?.(piece);
      this.captions.add(piece);
    }
    let isSpoken = true;
    for (const [index, piece] of pieces.entries()) {
      if (!isSpoken || turn.signal.aborted) break;
      isSpoken = await this.speak(
        piece,
        turn.signal,
        index === 0 ? onStart : undefined,
      );
    }
    if (!turn.signal.aborted) this.captions.finish();
    this.finishTalk(turn);
    if (turn.signal.aborted) return "cut";
    return isSpoken ? "said" : "failed";
  }

  /** Keeps what the person sees while the voice is on hold. */
  private showTalk(
    phase: "thinking" | "speaking",
    change: Partial<VoiceState> = {},
  ): void {
    this.talkPhase = phase;
    const isSilenced = this.isHeld || this.isSuspended;
    this.update(isSilenced ? change : { ...change, phase });
  }

  private finishTalk(turn: AbortController): void {
    if (this.turn !== turn) return;
    this.turn = null;
    if (this.isHeld) {
      // The person is still talking, now in their own turn
      this.isHeld = false;
      this.unhold();
    } else if (this.deps.overlap && !turn.signal.aborted && !this.isSuspended) {
      // The microphone was open all along
      this.update({ phase: "listening" });
    }
  }

  /** It was only a noise, so the cat goes on. */
  private release(): void {
    if (!this.isHeld) return;
    this.isHeld = false;
    this.unhold();
    this.update({ phase: this.talkPhase });
  }

  /** One turn of the person, also when it begins over the cat. */
  private async hear(
    signal: AbortSignal,
    notice: string | null = null,
  ): Promise<Turn> {
    while (!signal.aborted) {
      const audio = await this.listen(signal, notice);
      if (signal.aborted) return null;
      if (!this.isHeld) this.turnEnd = Date.now();
      if (audio === "failed") return { problem: NOTICES.microphone };
      if (!audio) return { problem: NOTICES.idle };

      if (!this.isHeld) this.update({ phase: "transcribing", notice: null });
      const text = await this.transcribe(audio, signal);
      if (signal.aborted) return null;
      if (this.isHeld) {
        if (!text || !isInterruption(text, audio)) {
          this.release();
          continue;
        }
        if (asksForPause(text)) {
          this.isHeld = false;
          this.suspend(NOTICES.asked);
          continue;
        }
        this.interrupt();
        this.update({ phase: "transcribing", heard: text, reply: "" });
      }
      return text === null ? { problem: NOTICES.transcription } : { text };
    }
    return null;
  }

  private async listen(
    signal: AbortSignal,
    notice: string | null,
  ): Promise<Int16Array | null | "failed"> {
    const finish = new AbortController();
    this.finish = finish;
    /** What was on the screen before the words of this turn. */
    let before: Partial<VoiceState> = {};
    try {
      return await this.deps.listen({
        signal,
        finish: finish.signal,
        keepOpen: !!this.deps.overlap,
        onReady: () => {
          if (signal.aborted || this.isTalking || this.isSuspended) return;
          this.update({ phase: "listening", notice });
        },
        onSpeechStart: () => {
          if (signal.aborted) return;
          this.isSameTurn =
            this.isTalking &&
            !this.hasAnswered &&
            Date.now() - this.turnEnd < SAME_TURN_MS;
          before = {};
          if (this.isTalking) {
            this.isHeld = true;
            this.hold();
          }
          this.update({ phase: "hearing", notice: null });
        },
        onPause: (text) => {
          if (signal.aborted || this.isTalking) return;
          if (!text || asksForPause(text)) return;
          this.deps.draftReply?.(this.joinToLast(text));
        },
        onResume: () => this.deps.dropDraft?.(),
        onNoise: () => {
          if (signal.aborted) return;
          this.deps.dropDraft?.();
          if (this.isHeld) this.release();
          else this.update({ phase: "listening", ...before });
        },
        onText: (text, audio) => {
          if (signal.aborted) return;
          if (this.isHeld) {
            // "Espera" may be all, or the beginning of something else
            if (!isInterruption(text, audio) || asksForPause(text)) return;
            this.interrupt();
          }
          const { heard, reply } = this.state;
          before = { heard, reply, ...before };
          this.update({ heard: text, reply: "" });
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

  /** The screen follows the voice, which can take a while to be ready. */
  private async speak(
    sentence: string,
    signal: AbortSignal,
    onStart?: () => void,
  ): Promise<boolean> {
    try {
      await this.deps.speak(sentence, (spokenMs) => {
        if (signal.aborted) return;
        onStart?.();
        this.captions.start(spokenMs);
      });
      return true;
    } catch {
      return false;
    }
  }

  /** Speaks each piece as soon as it is written. Returns what went wrong. */
  private async answer(text: string): Promise<string | null> {
    const turn = new AbortController();
    this.turn = turn;
    this.hasAnswered = false;
    this.showTalk("thinking", { heard: text, reply: "", caption: ["", ""] });
    this.captions.reset();

    const reader = new SentenceReader();
    let written = "";
    let speech = Promise.resolve();
    let isMute = false;
    let hasSaid = false;
    const say = (sentences: string[], isOpener = false) => {
      for (const sentence of sentences) {
        hasSaid = true;
        this.deps.prepareSpeech?.(sentence);
        this.captions.add(sentence);
        speech = speech.then(async () => {
          if (turn.signal.aborted || isMute) return;
          const spoken = await this.speak(sentence, turn.signal, () => {
            this.showTalk("speaking");
            if (!isOpener) this.hasAnswered = true;
          });
          isMute = !spoken;
          // The rest of the answer is still being written.
          if ((isMute || isOpener) && !turn.signal.aborted) {
            this.showTalk("thinking");
          }
        });
      }
    };

    const late = setTimeout(() => {
      const isSilenced = this.isHeld || this.isSuspended;
      if (hasSaid || isSilenced || turn.signal.aborted) return;
      const opener = this.deps.lateOpener?.();
      if (opener) say([opener], true);
    }, LATE_MS);

    let result: ReplyResult;
    try {
      result = await this.deps.reply(
        text,
        turn.signal,
        (reply) => {
          if (turn.signal.aborted) return;
          written = reply;
          this.update({ reply });
          say(reader.read(reply));
        },
        (opener) => {
          if (!turn.signal.aborted && !hasSaid) say([opener], true);
        },
      );
    } catch {
      result = { success: false, message: NOTICES.reply };
    }
    clearTimeout(late);

    if (!turn.signal.aborted) say(reader.finish(written));
    await speech;

    this.finishTalk(turn);
    if (turn.signal.aborted) return null;
    this.captions.finish();
    if (!result.success) return result.message;
    return isMute ? NOTICES.speech : null;
  }
}
