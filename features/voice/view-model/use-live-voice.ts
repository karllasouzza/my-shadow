import type { ChatMessage } from "@/database/chat/types";
import {
  asksForStory,
  findRepetition,
  STORY_OPENING,
  toStoryMessages,
} from "@/features/voice/model/story-request";
import chatState$ from "@/database/chat";
import { createChatMessage } from "@/features/chat/model/chat-message";
import { useConversation } from "@/features/chat/view-model/hooks/useConversation";
import {
  LiveVoiceSession,
  NOTICES,
  type ReplyResult,
  type VoiceState,
} from "@/features/voice/model/live-voice-session";
import { toVoiceMessages } from "@/features/voice/model/voice-messages";
import { createEars } from "@/features/voice/service/microphone";
import { createSpeaker } from "@/features/voice/service/speaker";
import { transcribeTurn } from "@/features/voice/service/transcriber";
import {
  loadVoiceModels,
  type MissingModel,
} from "@/features/voice/service/voice-models";
import { releaseSpeech } from "@/shared/ai/speech";
import { getTextEngine, voiceCacheId } from "@/shared/ai/text-generation";
import { recall } from "@/shared/memory";
import { checkForHelp, type Risk } from "@/shared/safety";
import { AudioModule } from "expo-audio";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { useSharedValue } from "react-native-reanimated";

export type VoiceBlocker =
  MissingModel | "microphone-denied" | "microphone-blocked";

const KEEP_AWAKE_TAG = "live-voice";
const ENGINE_POLL_MS = 200;

async function askForMicrophone(): Promise<VoiceBlocker | null> {
  const current = await AudioModule.getRecordingPermissionsAsync();
  if (current.granted) return null;
  if (!current.canAskAgain) return "microphone-blocked";
  const answer = await AudioModule.requestRecordingPermissionsAsync();
  if (answer.granted) return null;
  return answer.canAskAgain ? "microphone-denied" : "microphone-blocked";
}

/** On iPhone, an open microphone sends the sound to the quiet ear speaker. */
async function setRecordingMode(allowsRecording: boolean): Promise<void> {
  if (Platform.OS !== "ios") return;
  await AudioModule.setAudioModeAsync({
    allowsRecording,
    playsInSilentMode: true,
  });
}

/** The chat tab may still be writing an answer with the same engine. */
async function waitForEngine(signal: AbortSignal): Promise<void> {
  while (getTextEngine().getState().isGenerating && !signal.aborted) {
    await new Promise((resolve) => setTimeout(resolve, ENGINE_POLL_MS));
  }
}

const lastAnswer = (history: readonly ChatMessage[]) =>
  history.findLast(({ role }) => role === "assistant")?.content;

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
  const [attempt, setAttempt] = useState(0);
  /** Shows who to call while the last answer was help. */
  const [helpRisk, setHelpRisk] = useState<Risk | null>(null);

  const reply = useCallback(
    async (
      text: string,
      signal: AbortSignal,
      onText: (text: string) => void,
      onCompose: (opening: string) => void,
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

      const isStory = asksForStory(text);
      if (isStory) onCompose(STORY_OPENING);

      await waitForEngine(signal);
      const history = getMessages(id);
      const { messages: prompt, memoryIds } = recall(
        history,
        id,
        cutRef.current.id === id ? cutRef.current.messages : 0,
      );
      const enough = new AbortController();
      const stop = () => enough.abort();
      signal.addEventListener("abort", stop);
      if (signal.aborted) stop();

      let written = "";
      const result = await engine.generate(
        isStory
          ? toStoryMessages(text, lastAnswer(history))
          : toVoiceMessages(prompt, question),
        {
          ...(isStory
            ? { isLongReply: true }
            : {
                conversationId: voiceCacheId(id),
                history: toVoiceMessages(history, question),
              }),
          enableThinking: false,
          maxTokens: -1,
          abortSignal: enough.signal,
          onEvent: (event) => {
            if (event.type === "context" && !isStory) {
              cutRef.current = { id, messages: event.cutMessages };
            }
            if (event.type !== "text" || enough.signal.aborted) return;
            written += event.token;
            const repeatedAt = findRepetition(written);
            if (repeatedAt !== null) {
              written = written.slice(0, repeatedAt);
              stop();
            }
            onText(written);
          },
        },
      );
      signal.removeEventListener("abort", stop);

      if (!written && result.success && result.data.text && !signal.aborted) {
        written = result.data.text;
        onText(written);
      }
      if (written.trim()) {
        addMessage(id, {
          ...createChatMessage("assistant", written.trim(), undefined, modelId),
          ...(memoryIds.length > 0 && !isStory && { memoryIds }),
        });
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

      const models = await loadVoiceModels();
      if (!active) return;
      if ("missing" in models) return setBlocker(models.missing);

      // The first answer does not wait for the whole conversation to be read
      const id = conversationRef.current;
      void getTextEngine().prepareConversation(
        toVoiceMessages(id ? getMessages(id) : [], question),
        {
          conversationId: id ? voiceCacheId(id) : undefined,
          enableThinking: false,
        },
      );

      const speaker = createSpeaker(() => sessionRef.current?.pause());
      const ears = createEars(transcribeTurn, (value) => level.set(value));
      const session = new LiveVoiceSession({
        listen: async (options) => {
          await setRecordingMode(true);
          return ears.listen(options);
        },
        transcribe: ears.understand,
        reply,
        prepareSpeech: speaker.prepare,
        speak: async (sentence) => {
          await setRecordingMode(false);
          await speaker.speak(sentence);
        },
        stopSpeaking: speaker.stop,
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
      if (status === "background") sessionRef.current?.pause();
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

  const awake = state !== null && state.phase !== "paused";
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
    helpRisk,
    level,
    getConversationId: useCallback(() => conversationRef.current, []),
    resume: useCallback(() => sessionRef.current?.start(), []),
    pause: useCallback(() => sessionRef.current?.pause(), []),
    interrupt: useCallback(() => sessionRef.current?.interrupt(), []),
    finishTurn: useCallback(() => sessionRef.current?.finishTurn(), []),
    retry,
  };
}
