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
import {
  LiveVoiceSession,
  NOTICES,
  type ReplyResult,
  type VoiceState,
} from "@/features/voice/model/live-voice-session";
import {
  createOpeners,
  openerKind,
  OPENERS_IN_ORDER,
  type OpenerKind,
} from "@/features/voice/model/openers";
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
import { createSpeaker, type Speaker } from "@/features/voice/service/speaker";
import {
  completesSearch,
  isTurnFinished,
  transcribeTurn,
} from "@/features/voice/service/transcriber";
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
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useSharedValue } from "react-native-reanimated";

export type VoiceBlocker = MissingModel | MicrophoneBlocker;

const KEEP_AWAKE_TAG = "live-voice";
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

/** Records the openers one by one, only while nothing else needs the phone. */
async function recordOpeners(
  speaker: Speaker,
  isWanted: () => boolean,
  isQuiet: () => boolean,
): Promise<void> {
  for (const opener of OPENERS_IN_ORDER) {
    while (isWanted() && !isQuiet()) {
      await new Promise((resolve) => setTimeout(resolve, ENGINE_POLL_MS));
    }
    if (!isWanted()) return;
    // Without one, the answer only begins in silence
    await speaker.record(opener).catch(() => {});
  }
}

interface LiveVoiceOptions {
  conversationId: string | null;
  /** What the cat asked in the widget that opened this conversation. */
  question?: string;
}

export function useLiveVoice({ conversationId, question }: LiveVoiceOptions) {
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
  /** Shows who to call while the last answer was help. */
  const [helpRisk, setHelpRisk] = useState<Risk | null>(null);

  const speakerRef = useRef<Speaker | null>(null);
  const draftsRef = useRef<ReturnType<
    typeof createDraftReplies<Outcome>
  > | null>(null);
  const openersRef = useRef<ReturnType<typeof createOpeners> | null>(null);

  const offerOpener = useCallback(
    (kind: OpenerKind | null, onWait: (opener: string) => void) => {
      const opener = kind && openersRef.current?.(kind);
      if (opener) onWait(opener);
    },
    [],
  );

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
      const outcome = await write(
        toVoiceMessages(
          asked === undefined ? prompt : withLastMessage(prompt, asked),
          question,
        ),
        {
          conversationId: id ? voiceCacheId(id) : undefined,
          history: toOpening(history, question),
        },
        (answer) => agreeWith(answer, treatment, text, cat?.sex),
        signal,
        onText,
      );
      return { ...outcome, memoryIds };
    },
    [question],
  );

  const reply = useCallback(
    async (
      text: string,
      signal: AbortSignal,
      onText: (text: string) => void,
      onWait: (opener: string) => void,
    ): Promise<ReplyResult> => {
      const engine = getTextEngine();
      const modelId = engine.getState().modelId ?? "unknown";
      const id = conversationRef.current ?? create(modelId);
      conversationRef.current = id;
      addMessage(id, createChatMessage("user", text));

      // Small models gave dangerous answers to people in danger
      const help = checkForHelp(getMessages(id));
      setHelpRisk(help?.risk ?? null);
      if (help) {
        addMessage(id, {
          ...createChatMessage("assistant", help.text),
          helpRisk: help.risk,
        });
        onText(help.text);
        return { success: true };
      }

      const history = getMessages(id);
      const action = await runAppAction(history, id, {
        signal,
        onSearch: () => offerOpener("search", onWait),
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
      if (!draft || !speakerRef.current?.isRehearsed()) {
        offerOpener(isLong ? "question" : openerKind(text), onWait);
      }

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
    [addMessage, converse, create, getMessages, offerOpener],
  );

  /** Reads what was said so far, so that less is left for the end. */
  const isReadingRef = useRef(false);
  const readAhead = useCallback(
    (text: string) => {
      // The next words come with everything that was said before
      if (isReadingRef.current || getTextEngine().getState().isGenerating) {
        return;
      }
      isReadingRef.current = true;
      const id = conversationRef.current;
      const history = id ? getMessages(id) : [];
      getTextEngine()
        .prepareConversation(
          toOpening([...history, createChatMessage("user", text)], question),
          {
            conversationId: id ? voiceCacheId(id) : undefined,
            enableThinking: false,
          },
        )
        // It is read with the answer
        .catch(() => {})
        .finally(() => (isReadingRef.current = false));
    },
    [getMessages, question],
  );

  /** Begins to answer in silence, when it can be thrown away with no trace. */
  const draftReply = useCallback(
    (text: string) => {
      const id = conversationRef.current;
      const before = id ? getMessages(id) : [];
      const history = [...before, createChatMessage("user", text)];
      const isPlain =
        !checkForHelp(history) &&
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

    const prepare = async () => {
      const microphoneProblem = await askForMicrophone();
      if (!active) return;
      if (microphoneProblem) return setBlocker(microphoneProblem);

      const models = await loadVoiceModels(() => active);
      if (!active || !models) return;
      if ("missing" in models) return setBlocker(models.missing);

      // The first answer does not wait for the whole conversation to be read
      const id = conversationRef.current;
      const reading = getTextEngine().prepareConversation(
        toOpening(id ? getMessages(id) : [], question),
        {
          conversationId: id ? voiceCacheId(id) : undefined,
          enableThinking: false,
        },
      );

      const hearsOnlyPerson = cancelsEcho();
      setCanTalkOver(hearsOnlyPerson);
      const speaker = createSpeaker(() => sessionRef.current?.pause());
      speakerRef.current = speaker;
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
        readAhead,
        draftReply,
        dropDraft: () => draftsRef.current?.discard(),
        prepareSpeech: speaker.prepare,
        speak: async (sentence) => {
          await setRecordingMode(false);
          await speaker.speak(sentence);
        },
        stopSpeaking: speaker.stop,
        holdSpeaking,
        resumeSpeaking,
        pauseMicrophone: (isPaused) =>
          ears.setMuted(isPaused || isMutedRef.current),
        overlap: hearsOnlyPerson,
        completes: completesSearch,
        onChange: (next) => {
          if (active) setState(next);
        },
      });
      sessionRef.current = session;
      if (AppState.currentState === "background") {
        setState(session.getState());
      } else {
        session.start(
          question,
          models.listening === "light" ? NOTICES.lightListening : null,
        );
      }
      await reading.catch(() => {});
      await recordOpeners(
        speaker,
        () => active,
        () =>
          session.getState().phase === "listening" &&
          !getTextEngine().getState().isGenerating,
      );
    };

    prepare().catch(() => {
      if (active) setBlocker("load-failed");
    });

    return () => {
      active = false;
      sessionRef.current?.pause();
      sessionRef.current = null;
      void releaseSpeech();
    };
  }, [attempt, draftReply, getMessages, level, question, readAhead, reply]);

  // The microphone never stays open while the app is out of sight.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      const session = sessionRef.current;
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

  // Waiting with the microphone off, the screen may turn off and pause it all
  const awake =
    state !== null &&
    state.phase !== "paused" &&
    !(isMuted && state.phase === "listening");
  useEffect(() => {
    if (!awake) return;
    // Failing here only lets the screen turn off by itself.
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [awake]);

  return {
    state,
    blocker,
    canTalkOver,
    helpRisk,
    isMuted,
    level,
    getConversationId: useCallback(() => conversationRef.current, []),
    resume: useCallback(() => sessionRef.current?.resume(), []),
    pause: useCallback(() => sessionRef.current?.suspend(), []),
    interrupt: useCallback(() => sessionRef.current?.interrupt(), []),
    setMuted: useCallback((value: boolean) => {
      const isPaused = sessionRef.current?.getState().phase === "paused";
      isMutedRef.current = value;
      earsRef.current?.setMuted(value || isPaused);
      setIsMuted(value);
    }, []),
    finishTurn: useCallback(() => sessionRef.current?.finishTurn(), []),
    retry,
  };
}
