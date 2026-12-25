import {
  LiveVoiceSession,
  type VoicePhase,
} from "@/features/voice/model/live-voice-session";
import {
  FRAME_MS,
  frameLevel,
  MIN_THRESHOLD,
  SAMPLE_RATE,
} from "@/features/voice/model/turn-detector";
import { toVoiceMessages } from "@/features/voice/model/voice-messages";
import { toStoryMessages } from "@/features/voice/model/story-request";
import {
  createEars,
  joinFrames,
  openMicrophone,
} from "@/features/voice/service/microphone";
import { askForMicrophone } from "@/features/voice/service/microphone-access";
import { createDraftReplies } from "@/features/voice/service/draft-replies";
import { createSpeaker } from "@/features/voice/service/speaker";
import {
  isTurnFinished,
  transcribeTurn,
} from "@/features/voice/service/transcriber";
import { getVoicePath, VOICE_PACK_FILES } from "@/shared/ai/models";
import {
  cancelsEcho,
  holdSpeaking,
  loadSpeech,
  play,
  releaseSpeech,
  resumeSpeaking,
  synthesize,
  transcribe,
} from "@/shared/ai/speech";
import {
  voiceCacheId,
  type CompletionTimings,
  type Message,
  type TextEngine,
} from "@/shared/ai/text-generation";
import { Directory, File } from "expo-file-system";
import * as text from "./conversation";
import type { Emit } from "./scenarios";

const WAV_HEADER_BYTES = 44;
const FRAME_SAMPLES = (SAMPLE_RATE * FRAME_MS) / 1_000;
const VOICE_LEVEL = 0.01;
const REPLY_TOKENS = 96;
const STORY_TOKENS = 200;
const ROUNDS = 3;
/** The person takes a while to start talking after opening a long chat. */
const SCREEN_OPEN_MS = 20_000;
const MANY_TURNS = 20;
/** Said while the answer is made, as in the real screen. */
const OPENERS = {
  quick: "Estou pensando…",
  slow: "Estou pensando, um segundo…",
};
/** Messages from which the real screen takes the conversation as long. */
const LONG_HISTORY = 4;
const TURN_TIMEOUT_MS = 90_000;
/** Making the sound takes less than the first, and it lasts for more than the second. */
const SOUND_READY_MS = 8_000;
const INTERRUPT_AFTER_MS = 2_000;

interface VoiceRun {
  engine: TextEngine;
  emit: Emit;
  /** Folder on the phone with `voice/{listening,speaking}` and `*.wav`. */
  folder: string;
  recordings: string[];
  pause: () => Promise<void>;
}

interface Speech {
  name: string;
  audio: Int16Array;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runVoice(run: VoiceRun): Promise<void> {
  copyVoice(run.folder);
  const speeches = await readSpeeches(run);
  await openSpeech(run);
  await measureTranscription(run, speeches);
  for (let round = 1; round <= ROUNDS; round++) {
    await measureTurns(run, speeches, round);
  }
  const told = await speakTurn(
    run,
    { id: "voz-historia", history: [] },
    speeches[0],
    true,
  );
  run.emit({ event: "check", name: "história falada", value: told });
  await measureInterruption(run);
  await measureManyTurns(run, speeches[0]);
  const start = Date.now();
  await releaseSpeech();
  run.emit({ event: "check", name: "fechar", value: { ms: since(start) } });
  // The conversation goes on by text. An idle app keeps the freed memory for
  // itself, and gives it back to Android only with the next work
  await wait(1_500);
  await run.engine.generate([{ role: "user", content: "Oi" }], {
    enableThinking: false,
    maxTokens: 16,
  });
  await wait(1_500);
  run.emit({ event: "check", name: "depois de fechar", value: {} });
  await run.pause(); // the script reads the memory
}

const since = (start: number) => Date.now() - start;

/**
 * Puts the models where a download would, so the app runs as it always does.
 * The app can read the files of the folder, but cannot list them.
 */
function copyVoice(folder: string) {
  for (const { part, name } of VOICE_PACK_FILES) {
    const target = new Directory(`file://${getVoicePath(part)}`);
    target.create({ intermediates: true, idempotent: true });
    const copy = new File(target, name);
    if (!copy.exists) {
      new File(`file://${folder}/voice/${part}/${name}`).copy(copy);
    }
  }
}

async function readSpeeches({ folder, recordings }: VoiceRun) {
  return Promise.all(
    recordings.map(async (name): Promise<Speech> => {
      const bytes = await new File(`file://${folder}/${name}`).bytes();
      const audio = new Int16Array(bytes.slice(WAV_HEADER_BYTES).buffer);
      return { name, audio };
    }),
  );
}

async function openSpeech({ emit, pause }: VoiceRun) {
  const start = Date.now();
  const loaded = await loadSpeech();
  if (!loaded.success) throw new Error(loaded.error.message);
  const value = { ms: since(start), listening: loaded.data };
  emit({ event: "check", name: "abrir escuta e fala", value });
  await pause();
}

async function measureTranscription({ emit }: VoiceRun, speeches: Speech[]) {
  for (const { name, audio } of speeches) {
    const start = Date.now();
    const heard = await transcribe(audio, new AbortController().signal);
    emit({
      event: "check",
      name: `transcrição ${name}`,
      value: {
        ms: since(start),
        audioMs: Math.round((audio.length / SAMPLE_RATE) * 1_000),
        text: heard,
      },
    });
  }
}

/** Plays a recording in place of the microphone, at the speed of speech. */
function createRecording({ audio }: Speech) {
  const recording = { speechEndedAt: 0 };
  const silence = new Int16Array(FRAME_SAMPLES).fill(60);
  const open = async (onFrame: (frame: Int16Array) => void) => {
    let position = -5 * FRAME_SAMPLES; // the room before the voice
    let lastVoice = 0;
    for (let i = 0; i < audio.length; i += FRAME_SAMPLES) {
      const level = frameLevel(audio.subarray(i, i + FRAME_SAMPLES));
      if (level > VOICE_LEVEL) lastVoice = i;
    }
    const timer = setInterval(() => {
      const hasAudio = position >= 0 && position + FRAME_SAMPLES < audio.length;
      const frame = hasAudio
        ? audio.slice(position, position + FRAME_SAMPLES)
        : silence;
      if (position === lastVoice) recording.speechEndedAt = Date.now();
      position += FRAME_SAMPLES;
      onFrame(frame);
    }, FRAME_MS);
    return () => clearInterval(timer);
  };
  return Object.assign(recording, { open });
}

const STORIES = [
  "Me conta uma história de um gato.",
  "Conta uma história de um gato que tinha medo do escuro.",
  "Inventa uma história sobre a lua para eu dormir.",
];

/** The whole story is written before the reading starts. */
export async function runStories({ engine, emit }: VoiceRun): Promise<void> {
  for (const content of STORIES) {
    const start = Date.now();
    const result = await engine.generate(toStoryMessages(content), {
      enableThinking: false,
      maxTokens: -1,
      isLongReply: true,
    });
    if (!result.success) throw new Error(result.error.message);
    const { text: story, timings } = result.data;
    emit({
      event: "check",
      name: `história: ${content}`,
      value: { ms: since(start), story, ...timings },
    });
  }
}

/** Loudness from which the detector may take a sound for a voice. */
const HEARD_LEVEL = MIN_THRESHOLD;

const READINGS = [
  "Pesquisa na internet uma receita de pão de queijo.",
  "Me conta a história de um gato que voa de avião.",
  "Quais são as notícias de hoje sobre a chuva na cidade?",
];
const READING_MS = 6_500;

const toWords = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Words to add, remove or change to go from one text to the other. */
function countWordErrors(expected: string, heard: string): number {
  const right = toWords(expected);
  let row = right.map((_, i) => i + 1);
  toWords(heard).forEach((word, line) => {
    const next: number[] = [];
    right.forEach((other, i) => {
      const left = next[i - 1] ?? line + 1;
      const diagonal = i ? row[i - 1] : line;
      next.push(
        Math.min(left + 1, row[i] + 1, diagonal + (word === other ? 0 : 1)),
      );
    });
    row = next;
  });
  return row.at(-1)!;
}

/**
 * The same sentences read with the two kinds of recording, one after the other,
 * to see whether taking the echo out also hurts the voice.
 */
export async function runRecordings(
  { emit, folder }: VoiceRun,
  show: (text: string) => void,
): Promise<void> {
  const blocked = await askForMicrophone();
  if (blocked) throw new Error(blocked);
  copyVoice(folder);
  show("Vão aparecer frases. Leia cada uma em voz alta, com calma.");
  const loaded = await loadSpeech();
  if (!loaded.success) throw new Error(loaded.error.message);
  await wait(3_000);
  for (const [index, sentence] of READINGS.entries()) {
    // Alternated, so that neither is always the first
    for (const cancelsEcho of index % 2 ? [true, false] : [false, true]) {
      show("Prepare-se…");
      const frames: Int16Array[] = [];
      const stop = await openMicrophone((f) => frames.push(f), cancelsEcho);
      await wait(1_200);
      show(`LEIA AGORA:\n\n${sentence}`);
      await wait(READING_MS);
      stop();
      show("Entendendo…");
      const audio = joinFrames(frames);
      const heard = await transcribe(audio, new AbortController().signal);
      let energy = 0;
      let edges = 0;
      for (let i = 1; i < audio.length; i++) {
        energy += audio[i] ** 2;
        edges += (audio[i] - audio[i - 1]) ** 2;
      }
      const levels = frames.map(frameLevel);
      emit({
        event: "check",
        name: cancelsEcho ? "sem eco" : "comum",
        value: {
          errors: countWordErrors(sentence, heard),
          words: toWords(sentence).length,
          heard,
          levels: levels.map((level) => Math.round(level * 10_000)),
          // Higher when the sharp sounds, as "s" and "z", are there
          sharpness: edges / energy,
        },
      });
    }
  }
  show("Pronto, obrigada!");
  await releaseSpeech();
}

/** The held sound has to take as much longer as the hold lasted. */
async function playWithHold(): Promise<object> {
  const say = async (holdMs: number) => {
    const sound = await synthesize("Uma frase para testar a pausa da voz.", 7);
    const start = Date.now();
    const done = play(sound!);
    if (holdMs) {
      await wait(600);
      holdSpeaking();
      await wait(holdMs);
      resumeSpeaking();
    }
    const result = await done;
    return { ms: since(start), result };
  };
  return { straight: await say(0), held: await say(1_000) };
}

/**
 * The real microphone and the real loudspeaker, for some minutes of stories. In
 * silence nothing may interrupt; with a person, each time they talk over her is
 * one line. Only counts and times are reported, never what was said.
 */
export async function runTalkOver(
  { engine, emit, folder }: VoiceRun,
  minutes: number,
): Promise<void> {
  const blocked = await askForMicrophone();
  if (blocked) throw new Error(blocked);
  copyVoice(folder);
  const loaded = await loadSpeech();
  if (!loaded.success) throw new Error(loaded.error.message);
  const hasOverlap = cancelsEcho();
  const start = Date.now();
  let loudSince = 0;
  /** What is left of her voice in the microphone, in steps of 0.001. */
  const leftover: number[] = [];
  let heldAt = 0;
  let stories = 0;
  /** Nobody has to ask for the first story. */
  let hasAsked = false;
  const report = (name: string, value: object) =>
    emit({ event: "check", name, value: { at: since(start), ...value } });

  const ears = createEars(
    transcribeTurn,
    (level) => {
      const step = Math.floor(level * 1_000);
      leftover[step] = (leftover[step] ?? 0) + 1;
      if (level <= HEARD_LEVEL) loudSince = 0;
      else loudSince ||= Date.now();
    },
    (onFrame) => openMicrophone(onFrame, hasOverlap),
    isTurnFinished,
  );
  const speaker = createSpeaker(() => report("perdeu o áudio", {}));
  const session = new LiveVoiceSession({
    listen: async (options) =>
      hasAsked ? ears.listen(options) : new Int16Array(1),
    transcribe: async (audio, signal) => {
      if (hasAsked) return ears.understand(audio, signal);
      hasAsked = true;
      return STORIES[0];
    },
    reply: async (heard, signal, onText) => {
      speaker.rest();
      if (heldAt) {
        const words = heard.split(/\s+/).filter(Boolean).length;
        report("interrompida", { afterMs: since(heldAt), words });
        heldAt = 0;
      }
      let written = "";
      while (!signal.aborted && since(start) < minutes * 60_000) {
        const before = written;
        stories++;
        const result = await engine.generate(
          toStoryMessages(STORIES[stories % STORIES.length]),
          {
            enableThinking: false,
            maxTokens: STORY_TOKENS,
            isLongReply: true,
            abortSignal: signal,
            onEvent: (event) => {
              if (event.type !== "text" || signal.aborted) return;
              written += event.token;
              onText(written);
            },
          },
        );
        if (!result.success || written === before) break;
        written += "\n\n";
      }
      return { success: true };
    },
    prepareSpeech: speaker.prepare,
    speak: speaker.speak,
    stopSpeaking: speaker.stop,
    holdSpeaking: () => {
      holdSpeaking();
      heldAt = Date.now();
      report("calou", { frameToHoldMs: heldAt - loudSince });
    },
    resumeSpeaking: () => {
      resumeSpeaking();
      if (heldAt) report("retomou", { afterMs: since(heldAt) });
      heldAt = 0;
    },
    pauseMicrophone: ears.setMuted,
    overlap: hasOverlap,
    onChange: () => {},
  });
  report("começou", { hasOverlap, listening: loaded.data });
  report("som depois da pausa", await playWithHold());
  session.start();
  while (since(start) < minutes * 60_000) await wait(1_000);
  session.pause();
  report("terminou", { stories, leftover });
  await releaseSpeech();
}

interface Conversation {
  id: string;
  history: Message[];
}

/** One whole turn: the same pieces as the real screen, without the screen. */
async function speakTurn(
  { engine }: VoiceRun,
  conversation: Conversation,
  speech: Speech,
  isStory = false,
) {
  const recording = createRecording(speech);
  const at: Partial<
    Record<
      VoicePhase | "live" | "text" | "sentence" | "sound" | "answer",
      number
    >
  > = {};
  let droppedDrafts = 0;
  let newTokens = 0;
  let liveTexts = 0;
  const starts: number[] = [];
  const ends: number[] = [];
  /** When the caption changed, to compare with when each piece was heard. */
  const shown: number[] = [];
  let firstLength = 0;
  let finish = () => {};
  const finished = new Promise<void>((resolve) => (finish = resolve));

  const countTokens = async (content: string) =>
    (await engine.getContext()!.tokenize(content)).tokens.length;

  const ears = createEars(
    transcribeTurn,
    () => {},
    recording.open,
    isTurnFinished,
  );
  let saying = "";
  const speaker = createSpeaker(
    () => finish(),
    (startedAt) => {
      at.sound ??= startedAt;
      if (saying !== opener) at.answer ??= startedAt;
      starts.push(startedAt);
    },
  );
  const opener =
    OPENERS[conversation.history.length > LONG_HISTORY ? "slow" : "quick"];
  await speaker.record(opener);
  const write = async (
    history: Message[],
    signal: AbortSignal,
    onText: (text: string) => void,
  ) => {
    delete at.text;
    let written = "";
    const result = await engine.generate(
      isStory ? toStoryMessages(STORIES[0]) : toVoiceMessages(history as never),
      {
        ...(isStory
          ? { isLongReply: true }
          : { conversationId: voiceCacheId(conversation.id) }),
        enableThinking: false,
        temperature: 0,
        maxTokens: isStory ? STORY_TOKENS : REPLY_TOKENS,
        abortSignal: signal,
        onEvent: (event) => {
          if (event.type !== "text") return;
          at.text ??= Date.now();
          written += event.token;
          onText(written);
        },
      },
    );
    if (!result.success) throw new Error(result.error.message);
    return { written, timings: result.data.timings };
  };
  const drafts = createDraftReplies<Awaited<ReturnType<typeof write>>>(speaker);
  let hasDraft = false;
  let timings: CompletionTimings | null = null;
  const withMessage = (content: string): Message[] => [
    ...conversation.history,
    { role: "user", content },
  ];
  const session = new LiveVoiceSession({
    listen: ears.listen,
    transcribe: ears.understand,
    draftReply: (heard) => {
      if (isStory) return;
      hasDraft = true;
      drafts.start(heard, (...to) => write(withMessage(heard), ...to));
    },
    dropDraft: () => {
      if (hasDraft) droppedDrafts += 1;
      hasDraft = false;
      drafts.discard();
    },
    reply: async (heard, signal, onText, onWait) => {
      hasDraft = false;
      const draft = drafts.take(heard);
      if (!draft || !speaker.isRehearsed()) onWait(opener);
      const lastAnswer = conversation.history.at(-1)?.content ?? "";
      newTokens = (await countTokens(lastAnswer)) + (await countTokens(heard));
      conversation.history = withMessage(heard);
      const outcome = draft
        ? await draft(signal, onText)
        : await write(conversation.history, signal, onText);
      timings = outcome.timings;
      conversation.history.push({
        role: "assistant",
        content: outcome.written,
      });
      return { success: true };
    },
    prepareSpeech: (sentence) => {
      if (!at.sentence && sentence !== opener) {
        firstLength = sentence.length;
        at.sentence = Date.now();
      }
      speaker.prepare(sentence);
    },
    speak: async (sentence, onStart) => {
      saying = sentence;
      await speaker.speak(sentence, (spokenMs) => {
        shown.push(Date.now());
        onStart(spokenMs);
      });
      ends.push(Date.now());
    },
    stopSpeaking: speaker.stop,
    holdSpeaking,
    resumeSpeaking,
    pauseMicrophone: () => {},
    onChange: ({ phase, heard }) => {
      if (phase === "hearing" && heard) {
        at.live ??= Date.now();
        liveTexts += 1;
      }
      at[phase] ??= Date.now();
      // Listening again, or stopped by a problem
      if (at.thinking && (phase === "listening" || phase === "paused")) {
        finish();
      }
    },
  });
  // Only the second time that it listens counts as the end
  session.start();
  await Promise.race([finished, wait(TURN_TIMEOUT_MS)]);
  const problem = session.getState().notice;
  session.pause();
  if (!recording.speechEndedAt) {
    throw new Error(`O turno terminou antes da fala em ${speech.name}`);
  }
  if (!at.sound || !at.text || !at.thinking) {
    throw new Error(`O turno não chegou à fala: ${problem ?? "sem aviso"}`);
  }

  const fromEnd = (time: number) => time - recording.speechEndedAt;
  return {
    // From when the voice was noticed to the first words on the screen
    firstLiveMs: at.live && at.hearing ? at.live - at.hearing : null,
    liveTexts,
    understoodMs: fromEnd(at.thinking),
    firstTextMs: fromEnd(at.text),
    firstSentenceMs: fromEnd(at.sentence!),
    firstSentenceLength: firstLength,
    firstSoundMs: fromEnd(at.sound),
    // Without the opener
    firstAnswerMs: at.answer ? fromEnd(at.answer) : null,
    droppedDrafts,
    // Silence between the pieces, besides the pauses of the text
    captionLagsMs: starts.map((start, i) => shown[i] - start),
    gapsMs: starts.slice(1).map((start, i) => start - ends[i]),
    newTokens,
    ...(timings as CompletionTimings | null),
  };
}

async function open({ engine }: VoiceRun, { id, history }: Conversation) {
  void engine.prepareConversation(toVoiceMessages(history as never), {
    conversationId: voiceCacheId(id),
    enableThinking: false,
  });
}

async function measureTurns(run: VoiceRun, speeches: Speech[], round: number) {
  const measure = async (
    scenario: string,
    conversation: Conversation,
    speech: Speech,
  ) => {
    const value = await speakTurn(run, conversation, speech);
    run.emit({ event: "check", name: `turno: ${scenario}`, value });
    await run.pause();
  };

  const short: Conversation = { id: `voz-${round}`, history: [] };
  await open(run, short);
  await wait(2_000);
  await measure("conversa nova", short, speeches[0]);
  await measure("turno seguinte", short, speeches[1]);

  const long = { id: `voz-longa-${round}`, history: [...text.history] };
  await open(run, long);
  await wait(SCREEN_OPEN_MS);
  await measure("conversa longa", long, speeches[2]);

  for (const { id } of [short, long]) await run.engine.forgetConversation(id);
}

/** From the tap to the end of the sound, in the middle of a sentence. */
async function measureInterruption({ emit }: VoiceRun) {
  const speaker = createSpeaker(() => {});
  for (let round = 1; round <= ROUNDS; round++) {
    const sentence = `Esta é a frase número ${round}, comprida o bastante para ser interrompida no meio, bem antes de chegar ao fim.`;
    // Only the sound counts, not the time to make it
    speaker.prepare(sentence);
    await wait(SOUND_READY_MS);
    const speech = speaker.speak(sentence);
    await wait(INTERRUPT_AFTER_MS);
    const start = Date.now();
    speaker.stop();
    await speech;
    const value = { ms: since(start) };
    emit({ event: "check", name: `interromper: ${round}`, value });
  }
}

/** The memory must not grow with the conversation. */
async function measureManyTurns(run: VoiceRun, speech: Speech) {
  const conversation: Conversation = { id: "voz-vinte", history: [] };
  for (let turn = 1; turn <= MANY_TURNS; turn++) {
    const { firstSoundMs } = await speakTurn(run, conversation, speech);
    run.emit({
      event: "check",
      name: `vinte turnos: ${turn}`,
      value: { firstSoundMs },
    });
    if (turn === 5 || turn === MANY_TURNS) await run.pause();
  }
  await run.engine.forgetConversation(conversation.id);
}
