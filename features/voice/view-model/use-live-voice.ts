import type { ChatMessage } from "@/database/chat/types";
import {
  asksForStory,
  continuesStory,
  findRepetition,
  toStoryMessages,
} from "@/features/voice/model/story-request";
import chatState$ from "@/database/chat";
import { createChatMessage } from "@/features/chat/model/chat-message";
import {
  isOnlyConversation,
  runAppAction,
  withLastMessage,
} from "@/features/chat/model/app-action";
import { useConversation } from "@/features/chat/view-model/hooks/useConversation";
import { IdleClock } from "@/features/voice/model/idle-clock";
import {
  asksForQuiet,
  asksForTopics,
} from "@/features/voice/model/interruption";
import {
  LiveVoiceSession,
  NOTICES,
  type ReplyResult,
  type VoiceState,
} from "@/features/voice/model/live-voice-session";
import {
  createOpeners,
  isWorthThinking,
  OPENERS_IN_ORDER,
  type OpenerKind,
} from "@/features/voice/model/openers";
import type { Opening } from "@/features/voice/model/openings";
import {
  firstWait,
  invitesQuestion,
  PRESENCE,
  withQuestionHint,
} from "@/features/voice/model/proactive";
import { SentenceReader } from "@/features/voice/model/speech-text";
import {
  toVoiceMessages,
  toWritingMessages,
} from "@/features/voice/model/voice-messages";
import { keepStory, lastStory } from "@/features/voice/service/keep-story";
import {
  createEars,
  openMicrophone,
} from "@/features/voice/service/microphone";
import {
  askForMicrophone,
  setRecordingMode,
  type MicrophoneBlocker,
} from "@/features/voice/service/microphone-access";
import { createDraftReplies } from "@/features/voice/service/draft-replies";
import {
  keepCallAlive,
  type LiveCall,
} from "@/features/voice/service/live-call";
import { createNudges } from "@/features/voice/service/nudges";
import { createSpeaker, type Speaker } from "@/features/voice/service/speaker";
import {
  countNudge,
  findOpening,
  nudgeCounts,
  rememberOpening,
} from "@/features/voice/service/topics";
import {
  completesSearch,
  isTurnFinished,
  transcribeTurn,
} from "@/features/voice/service/transcriber";
import { bringsUpTopics } from "@/features/voice/service/voice-choice";
import {
  loadVoiceModels,
  type MissingModel,
} from "@/features/voice/service/voice-models";
import {
  cancelsEcho,
  holdSpeaking,
  releaseSpeech,
  resumeSpeaking,
} from "@/shared/ai/speech";
import {
  getTextEngine,
  voiceCacheId,
  type GenerateOptions,
  type Message,
} from "@/shared/ai/text-generation";
import { recall, startWithPinned } from "@/shared/memory";
import {
  agreeWith,
  getProfile,
  startWithProfile,
  withProfile,
} from "@/shared/profile";
import { checkForHelp, type Risk } from "@/shared/safety";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useSharedValue } from "react-native-reanimated";

export type VoiceBlocker = MissingModel | MicrophoneBlocker;

const ENGINE_POLL_MS = 200;

/** The chat tab may still be writing an answer with the same engine. */
async function waitForEngine(signal: AbortSignal): Promise<void> {
  while (getTextEngine().getState().isGenerating && !signal.aborted) {
    await new Promise((resolve) => setTimeout(resolve, ENGINE_POLL_MS));
  }
}

/** Enough of a story for the model to continue it. */
const STORY_TAIL = 1_200;

function wasStory(history: readonly ChatMessage[], storyId?: string): boolean {
  const last = history.findLast(({ role }) => role === "assistant");
  return !!storyId && !!last?.documentIds?.includes(storyId);
}

interface Outcome {
  success: boolean;
  /** As the model wrote it. */
  written: string;
  /** As it is said and saved. */
  polished: string;
  memoryIds?: string[];
  /** Oldest messages that the model did not read. */
  cutMessages?: number;
}

/** Writes an answer, and stops when the model begins to repeat itself. */
async function write(
  messages: Message[],
  options: Pick<GenerateOptions, "conversationId" | "history" | "isLongReply">,
  polish: (answer: string) => string,
  signal: AbortSignal,
  onText: (text: string) => void,
): Promise<Outcome> {
  const enough = new AbortController();
  const stop = () => enough.abort();
  signal.addEventListener("abort", stop);
  if (signal.aborted) stop();
  let written = "";
  let cutMessages: number | undefined;
  const result = await getTextEngine().generate(messages, {
    ...options,
    enableThinking: false,
    maxTokens: -1,
    abortSignal: enough.signal,
    onEvent: (event) => {
      if (event.type === "context" && !options.isLongReply) {
        cutMessages = event.cutMessages;
      }
      if (event.type !== "text" || enough.signal.aborted) return;
      written += event.token;
      const repeatedAt = findRepetition(written);
      if (repeatedAt !== null) {
        written = written.slice(0, repeatedAt);
        stop();
      }
      onText(polish(written));
    },
  });
  signal.removeEventListener("abort", stop);

  if (!written && result.success && result.data.text && !signal.aborted) {
    written = result.data.text;
    onText(polish(written));
  }
  return {
    success: result.success,
    written,
    polished: polish(written.trim()),
    cutMessages,
  };
}

/** What the model reads, with what the cat remembers about the person. */
function planReply(
  history: readonly ChatMessage[],
  id: string | null,
  cut: { id: string; messages: number },
) {
  const { messages, memoryIds } = recall(
    history,
    id ?? "",
    cut.id === id ? cut.messages : 0,
  );
  return { prompt: withProfile(messages), memoryIds };
}

/** How every prompt of this conversation begins, whatever is said next. */
const toOpening = (history: readonly ChatMessage[], question?: string) =>
  toVoiceMessages(startWithProfile(startWithPinned(history)), question);

const QUIET_REPLY = "Tudo bem. Fico só ouvindo.";
const TOPICS_REPLY = "Combinado. Volto a puxar assunto.";

/** Records the phrases one by one, only while nothing else needs the phone. */
async function recordPhrases(
  phrases: readonly string[],
  speaker: Speaker,
  isWanted: () => boolean,
  isQuiet: () => boolean,
): Promise<void> {
  for (const phrase of phrases) {
    while (isWanted() && !isQuiet()) {
      await new Promise((resolve) => setTimeout(resolve, ENGINE_POLL_MS));
    }
    if (!isWanted()) return;
    // Without one, the answer only begins in silence
    await speaker.record(phrase).catch(() => {});
  }
}

/** Something the cat brought up, which answers nothing. */
const toProactive = (text: string): ChatMessage => ({
  ...createChatMessage(
    "assistant",
    text,
    undefined,
    getTextEngine().getState().modelId ?? undefined,
  ),
  isProactive: true,
});

export interface LiveVoiceOptions {
  conversationId: string | null;
  /** What the cat asked in the widget that opened this conversation. */
  question?: string;
  /** The person ended the conversation outside the app. */
  onEnd: () => void;
  /** Nothing happened for a while. */
  onSilence: () => void;
}

export type LiveVoice = ReturnType<typeof useLiveVoice>;

export function useLiveVoice({
  conversationId,
  question,
  onEnd,
  onSilence,
}: LiveVoiceOptions) {
  const { create, addMessage, getMessages } = useConversation();
  const conversationRef = useRef(
    conversationId && chatState$.conversations.peek()?.[conversationId]
      ? conversationId
      : null,
  );
  /** Oldest messages the model did not read in the last answer. */
  const cutRef = useRef({ id: "", messages: 0 });
  const sessionRef = useRef<LiveVoiceSession | null>(null);
  const level = useSharedValue(0);

  const [state, setState] = useState<VoiceState | null>(null);
  const [blocker, setBlocker] = useState<VoiceBlocker | null>(null);
  /** Whether talking over the cat interrupts her. */
  const [canTalkOver, setCanTalkOver] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(false);
  const earsRef = useRef<ReturnType<typeof createEars> | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Null where the conversation cannot go on out of sight. */
  const callRef = useRef<LiveCall | null>(null);
  /** Shows who to call while the last answer was help. */
  const [helpRisk, setHelpRisk] = useState<Risk | null>(null);
  const hasHelpRef = useRef(false);
  /** Seconds until the call ends by itself, only when it is about to. */
  const [endsIn, setEndsIn] = useState<number | null>(null);
  const clockRef = useRef<IdleClock | null>(null);
  const touch = useCallback(() => clockRef.current?.restart(), []);

  const draftsRef = useRef<ReturnType<
    typeof createDraftReplies<Outcome>
  > | null>(null);
  const openersRef = useRef<ReturnType<typeof createOpeners> | null>(null);

  /** What the cat says as the call opens, chosen once. */
  const openingRef = useRef<Opening | null | undefined>(undefined);
  /** The opening of a new conversation, as the instructions carry it. */
  const questionRef = useRef(question);
  /** The opening that was heard, until the person answers and it is saved. */
  const unsavedRef = useRef<ChatMessage | null>(null);
  const nudgesRef = useRef<ReturnType<typeof createNudges> | null>(null);
  /** Whether what the person said last can be asked about. */
  const hasTopicRef = useRef(false);
  /** The person asked the cat to only listen. */
  const isQuietRef = useRef(false);
  /** How many answers of plain conversation were given in this call. */
  const repliesRef = useRef(0);
  const endsInRef = useRef<number | null>(null);
  const followNudges = useCallback(() => {
    const isListening = sessionRef.current?.getState().phase === "listening";
    nudgesRef.current?.follow(isListening && !isMutedRef.current);
  }, []);

  /** What to say if this answer takes longer than usual. */
  const lateKindRef = useRef<OpenerKind | null>(null);

  /** The answer of a conversation, which the drafts also begin. */
  const converse = useCallback(
    async (
      history: ChatMessage[],
      id: string | null,
      /** Replaces the last message in what the model reads. */
      asked: string | undefined,
      signal: AbortSignal,
      onText: (text: string) => void,
    ): Promise<Outcome> => {
      const { prompt, memoryIds } = planReply(history, id, cutRef.current);
      const { treatment, cat } = getProfile();
      const text = history.at(-1)!.content;
      const isTelling =
        asked === undefined &&
        bringsUpTopics() &&
        !isQuietRef.current &&
        invitesQuestion(text);
      // Next to the message, because the instructions stay read
      const request = isTelling
        ? withQuestionHint(prompt.at(-1)!.content, repliesRef.current)
        : asked;
      const outcome = await write(
        toVoiceMessages(
          request === undefined ? prompt : withLastMessage(prompt, request),
          questionRef.current,
        ),
        {
          conversationId: id ? voiceCacheId(id) : undefined,
          history: toOpening(history, questionRef.current),
        },
        (answer) => agreeWith(answer, treatment, text, cat?.sex),
        signal,
        onText,
      );
      return { ...outcome, memoryIds };
    },
    [],
  );

  const reply = useCallback(
    async (
      text: string,
      signal: AbortSignal,
      onText: (text: string) => void,
      onWait: (opener: string) => void,
    ): Promise<ReplyResult> => {
      lateKindRef.current = isWorthThinking(text) ? "think" : null;
      const engine = getTextEngine();
      const modelId = engine.getState().modelId ?? "unknown";
      const id = conversationRef.current ?? create(modelId);
      conversationRef.current = id;
      if (unsavedRef.current) addMessage(id, unsavedRef.current);
      unsavedRef.current = null;
      addMessage(id, createChatMessage("user", text));
      nudgesRef.current?.answered();
      hasTopicRef.current = false;

      // Small models gave dangerous answers to people in danger
      const help = checkForHelp(getMessages(id));
      setHelpRisk(help?.risk ?? null);
      hasHelpRef.current = !!help;
      if (help) {
        addMessage(id, {
          ...createChatMessage("assistant", help.text),
          helpRisk: help.risk,
        });
        onText(help.text);
        return { success: true };
      }

      // Outside of a silence that was asked for, "pode falar" is an answer
      if (asksForQuiet(text) || (isQuietRef.current && asksForTopics(text))) {
        isQuietRef.current = asksForQuiet(text);
        const said = isQuietRef.current ? QUIET_REPLY : TOPICS_REPLY;
        addMessage(id, createChatMessage("assistant", said));
        onText(said);
        return { success: true };
      }

      const history = getMessages(id);
      const action = await runAppAction(history, id, {
        signal,
        onSearch: () => {
          const opener = openersRef.current?.("search");
          if (opener) onWait(opener);
        },
      }).catch(() => null);
      if (action?.kind === "answer") {
        const { documentIds, text: said } = action;
        addMessage(id, {
          ...createChatMessage("assistant", said),
          ...(documentIds?.length && { documentIds }),
        });
        onText(said);
        return { success: true };
      }
      if (signal.aborted) return { success: true };

      const story = lastStory(id);
      const isAfterStory = wasStory(history, story?.id);
      // Reading or asking about a saved story is not a request for a new one
      const isStory =
        (!action || !!action.onAnswer) && asksForStory(text, isAfterStory);
      const isMore = isStory && continuesStory(text, isAfterStory);
      const continued = isMore ? story : undefined;
      // Without the documents, the story is only in the conversation
      const told =
        continued?.text ??
        history.findLast(({ role }) => role === "assistant")?.content;
      const isWriting = !isStory && !!action?.onAnswer;

      // A draft exists only for conversation
      const draft = draftsRef.current?.take(text);
      const isLong = isStory || isWriting;
      if (isLong) lateKindRef.current = "work";

      /** The app saves what it asked the model to write. */
      const keep = (
        whole: string,
      ): { documentIds?: string[]; problem?: string } => {
        if (signal.aborted || !isLong) return {};
        if (isStory) return keepStory(text, whole, id, continued);
        const documentIds = action!.onAnswer!(whole);
        return documentIds.length > 0
          ? { documentIds }
          : { problem: "Não consegui guardar esse texto nos documentos." };
      };

      let outcome = draft ? await draft(signal, onText) : null;
      if (!outcome || (!outcome.success && !outcome.written)) {
        await waitForEngine(signal);
        if (isLong) {
          const { prompt } = planReply(history, id, cutRef.current);
          const asked = action
            ? withLastMessage(prompt, action.prompt)
            : prompt;
          outcome = await write(
            isStory
              ? toStoryMessages(
                  text,
                  isMore ? told?.slice(-STORY_TAIL) : undefined,
                )
              : toWritingMessages(asked),
            { isLongReply: true },
            // A text to keep goes to the document as the model wrote it
            (answer) => answer,
            signal,
            onText,
          );
        } else {
          outcome = await converse(history, id, action?.prompt, signal, onText);
        }
      }
      if (!action && !isStory && !signal.aborted) {
        repliesRef.current += 1;
        hasTopicRef.current = invitesQuestion(text);
      }
      const { written, memoryIds = [], cutMessages } = outcome;
      if (cutMessages !== undefined) {
        cutRef.current = { id, messages: cutMessages };
      }
      if (written.trim()) {
        const { documentIds, problem } = keep(written.trim());
        // Where the answer came from is only for reading
        const ending = action?.ending?.(written) ?? "";
        addMessage(id, {
          ...createChatMessage(
            "assistant",
            outcome.polished + ending,
            undefined,
            modelId,
          ),
          ...(memoryIds.length > 0 && { memoryIds }),
          ...(documentIds?.length && { documentIds }),
        });
        if (problem) onText(`${written}\n\n${problem}`);
      }
      return outcome.success || written.trim()
        ? { success: true }
        : { success: false, message: NOTICES.reply };
    },
    [addMessage, converse, create, getMessages],
  );

  /** Begins to answer in silence, when it can be thrown away with no trace. */
  const draftReply = useCallback(
    (text: string) => {
      const id = conversationRef.current;
      const unsaved = unsavedRef.current ? [unsavedRef.current] : [];
      const before = [...(id ? getMessages(id) : []), ...unsaved];
      const history = [...before, createChatMessage("user", text)];
      const isPlain =
        !checkForHelp(history) &&
        !asksForQuiet(text) &&
        !(isQuietRef.current && asksForTopics(text)) &&
        isOnlyConversation(history, id ?? "") &&
        !asksForStory(text, wasStory(before, id ? lastStory(id)?.id : ""));
      if (!isPlain) return draftsRef.current?.discard();
      draftsRef.current?.start(text, async (signal, onText) => {
        // Also the draft of the last pause may still be stopping
        await waitForEngine(signal);
        return converse(history, id, undefined, signal, onText);
      });
    },
    [converse, getMessages],
  );

  useEffect(() => {
    let active = true;
    const clock = new IdleClock({
      hasHelp: () => hasHelpRef.current,
      isQuiet: () => isQuietRef.current,
      onCountdown: (seconds) => {
        endsInRef.current = seconds;
        setEndsIn(seconds);
      },
      onPause: () => sessionRef.current?.pause(NOTICES.idle),
      onEnd: onSilence,
    });
    clockRef.current = clock;
    const endCall = () => {
      callRef.current?.end();
      callRef.current = null;
    };

    const prepare = async () => {
      const microphoneProblem = await askForMicrophone();
      if (!active) return;
      if (microphoneProblem) return setBlocker(microphoneProblem);

      // Before the models, because the person may leave while they open
      const call = await keepCallAlive((action) => {
        clock.restart();
        if (action === "end") onEnd();
        else if (action === "pause") sessionRef.current?.suspend();
        else sessionRef.current?.resume();
      });
      if (!active) return call?.end();
      callRef.current = call;

      const models = await loadVoiceModels(() => active);
      if (!active || !models) return;
      if ("missing" in models) {
        endCall();
        return setBlocker(models.missing);
      }

      const id = conversationRef.current;
      const before = id ? getMessages(id) : [];
      openingRef.current ??= findOpening(id, question);
      const opening = openingRef.current;
      // In an old one, the instructions would change and be read all over again
      const isNew = before.length === 0;
      questionRef.current = isNew ? opening?.text : undefined;

      // The first answer does not wait for the whole conversation to be read.
      // The opening goes first: at the same time, its voice took 8 s to begin
      let startReading = () => {};
      const reading = new Promise<void>((resolve) => (startReading = resolve))
        .then(() =>
          getTextEngine().prepareConversation(
            toOpening(before, questionRef.current),
            {
              conversationId: id ? voiceCacheId(id) : undefined,
              enableThinking: false,
            },
          ),
        )
        .catch(() => {});
      if (!opening) startReading();

      const hearsOnlyPerson = cancelsEcho();
      setCanTalkOver(hearsOnlyPerson);
      const speaker = createSpeaker(() => sessionRef.current?.pause());
      draftsRef.current = createDraftReplies(speaker);
      openersRef.current = createOpeners(speaker.isRecorded);
      const ears = createEars(
        transcribeTurn,
        (value) => level.set(value),
        (onFrame) => openMicrophone(onFrame, hearsOnlyPerson),
        isTurnFinished,
      );
      earsRef.current = ears;
      const session = new LiveVoiceSession({
        listen: async (options) => {
          await setRecordingMode(true);
          // Whisper is too slow to follow the person
          return ears.listen(
            models.listening === "light"
              ? { ...options, onText: undefined }
              : options,
          );
        },
        transcribe: ears.understand,
        reply: (...request) => {
          speaker.rest();
          return reply(...request);
        },
        lateOpener: () => {
          const kind = lateKindRef.current;
          return kind && (openersRef.current?.(kind) ?? null);
        },
        draftReply,
        dropDraft: () => draftsRef.current?.discard(),
        prepareSpeech: speaker.prepare,
        speak: async (sentence, onStart) => {
          await setRecordingMode(false);
          await speaker.speak(sentence, onStart);
        },
        stopSpeaking: speaker.stop,
        holdSpeaking,
        resumeSpeaking,
        pauseMicrophone: (isPaused) =>
          ears.setMuted(isPaused || isMutedRef.current),
        overlap: hearsOnlyPerson,
        completes: completesSearch,
        onChange: (next) => {
          if (!active) return;
          clock.follow(next.phase);
          followNudges();
          if (next.phase !== "speaking") startReading();
          setState(next);
        },
      });
      sessionRef.current = session;
      nudgesRef.current = createNudges({
        firstWaitMs: firstWait(nudgeCounts()),
        canTalk: () =>
          bringsUpTopics() &&
          !isQuietRef.current &&
          !hasHelpRef.current &&
          endsInRef.current === null,
        hasTopic: () => hasTopicRef.current,
        rehearse: (phrase) => {
          const [first] = new SentenceReader().finish(phrase);
          if (!speaker.isRecorded(first)) speaker.rehearse(first);
        },
        forget: speaker.forget,
        tell: (phrase, onStart) => {
          speaker.rest();
          return session.nudge(phrase, onStart);
        },
        onAsked: (phrase) => {
          const id = conversationRef.current;
          if (id) addMessage(id, toProactive(phrase));
        },
        onResult: countNudge,
      });
      if (AppState.currentState === "background" && !call) {
        setState(session.getState());
        startReading();
      } else {
        session.start(
          opening?.text,
          models.listening === "light" ? NOTICES.lightListening : null,
          () => {
            if (!opening) return;
            rememberOpening(opening);
            nudgesRef.current?.opened();
            unsavedRef.current = toProactive(opening.text);
          },
        );
      }
      await reading;
      await recordPhrases(
        // Soon after the opening, one of the first may be needed
        [...(bringsUpTopics() ? PRESENCE : []), ...OPENERS_IN_ORDER],
        speaker,
        () => active,
        () =>
          session.getState().phase === "listening" &&
          !getTextEngine().getState().isGenerating,
      );
    };

    prepare().catch(() => {
      if (!active) return;
      endCall();
      setBlocker("load-failed");
    });

    return () => {
      active = false;
      clock.stop();
      nudgesRef.current?.stop();
      nudgesRef.current = null;
      sessionRef.current?.pause();
      sessionRef.current = null;
      endCall();
      void releaseSpeech();
    };
  }, [
    addMessage,
    attempt,
    draftReply,
    followNudges,
    getMessages,
    level,
    onEnd,
    onSilence,
    question,
    reply,
  ]);

  const isPaused = state?.phase === "paused";
  useEffect(() => callRef.current?.setPaused(isPaused), [isPaused]);

  // Without the notice of a call, the microphone never stays open out of sight.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      const session = sessionRef.current;
      if (callRef.current) return;
      // Paused by the person, the microphone is already off
      if (status === "background" && !session?.canGoOn) session?.pause();
    });
    return () => subscription.remove();
  }, []);

  const retry = useCallback(() => {
    setBlocker(null);
    setAttempt((value) => value + 1);
  }, []);

  // The person unblocks the microphone in the phone settings and comes back.
  useEffect(() => {
    if (blocker !== "microphone-blocked") return;
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") retry();
    });
    return () => subscription.remove();
  }, [blocker, retry]);

  return {
    state,
    blocker,
    canTalkOver,
    helpRisk,
    endsIn,
    isMuted,
    level,
    /** The person is there, so the call does not end now. */
    touch,
    getConversationId: useCallback(() => conversationRef.current, []),
    resume: useCallback(() => sessionRef.current?.resume(), []),
    pause: useCallback(() => sessionRef.current?.suspend(), []),
    /** Frees the microphone and the text model for something else. */
    stop: useCallback(() => sessionRef.current?.pause(), []),
    interrupt: useCallback(() => sessionRef.current?.interrupt(), []),
    setMuted: useCallback(
      (value: boolean) => {
        // Screen readers press it without a touch
        clockRef.current?.restart();
        const isPaused = sessionRef.current?.getState().phase === "paused";
        isMutedRef.current = value;
        earsRef.current?.setMuted(value || isPaused);
        followNudges();
        setIsMuted(value);
      },
      [followNudges],
    ),
    finishTurn: useCallback(() => sessionRef.current?.finishTurn(), []),
    retry,
  };
}
