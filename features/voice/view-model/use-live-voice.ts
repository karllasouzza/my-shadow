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
import { createSpeaker } from "@/features/voice/service/speaker";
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
import { getTextEngine, voiceCacheId } from "@/shared/ai/text-generation";
import { recall } from "@/shared/memory";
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

  const reply = useCallback(
    async (
      text: string,
      signal: AbortSignal,
      onText: (text: string) => void,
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
      const action = await runAppAction(history, id, { signal }).catch(
        () => null,
      );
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

      await waitForEngine(signal);
      const { messages: recalled, memoryIds } = recall(
        history,
        id,
        cutRef.current.id === id ? cutRef.current.messages : 0,
      );
      const prompt = withProfile(recalled);
      const { treatment, cat } = getProfile();
      const enough = new AbortController();
      const stop = () => enough.abort();
      signal.addEventListener("abort", stop);
      if (signal.aborted) stop();

      const asked = action ? withLastMessage(prompt, action.prompt) : prompt;
      const isLong = isStory || isWriting;
      /** A text to keep goes to the document as the model wrote it. */
      const polish = (answer: string) =>
        isLong ? answer : agreeWith(answer, treatment, text, cat?.sex);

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

      let written = "";
      const result = await engine.generate(
        isStory
          ? toStoryMessages(text, isMore ? told?.slice(-STORY_TAIL) : undefined)
          : isWriting
            ? toWritingMessages(asked)
            : toVoiceMessages(asked, question),
        {
          ...(isLong
            ? { isLongReply: true }
            : {
                conversationId: voiceCacheId(id),
                history: toVoiceMessages(startWithProfile(history), question),
              }),
          enableThinking: false,
          maxTokens: -1,
          abortSignal: enough.signal,
          onEvent: (event) => {
            if (event.type === "context" && !isLong) {
              cutRef.current = { id, messages: event.cutMessages };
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
        },
      );
      signal.removeEventListener("abort", stop);

      if (!written && result.success && result.data.text && !signal.aborted) {
        written = result.data.text;
        onText(polish(written));
      }
      if (written.trim()) {
        const { documentIds, problem } = keep(written.trim());
        // Where the answer came from is only for reading
        const ending = action?.ending?.(written) ?? "";
        addMessage(id, {
          ...createChatMessage(
            "assistant",
            polish(written.trim()) + ending,
            undefined,
            modelId,
          ),
          ...(memoryIds.length > 0 && !isLong && { memoryIds }),
          ...(documentIds?.length && { documentIds }),
        });
        if (problem) onText(`${written}\n\n${problem}`);
      }
      return result.success || written.trim()
        ? { success: true }
        : { success: false, message: NOTICES.reply };
    },
    [addMessage, create, getMessages, question],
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
      void getTextEngine().prepareConversation(
        toVoiceMessages(startWithProfile(id ? getMessages(id) : []), question),
        {
          conversationId: id ? voiceCacheId(id) : undefined,
          enableThinking: false,
        },
      );

      const hearsOnlyPerson = cancelsEcho();
      setCanTalkOver(hearsOnlyPerson);
      const speaker = createSpeaker(() => sessionRef.current?.pause());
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
  }, [attempt, getMessages, level, question, reply]);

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
