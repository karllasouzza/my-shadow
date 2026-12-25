import { getVoiceCall } from "@/features/voice/view-model/voice-call";
import chatState$ from "@/database/chat";
import { isAbilityOn } from "@/shared/abilities";
import { aiError, aiInfo } from "@/shared/ai/log";
import { getTextEngine } from "@/shared/ai/text-generation";
import { recall, startWithPinned } from "@/shared/memory";
import {
  agreeWith,
  getProfile,
  startWithProfile,
  withProfile,
} from "@/shared/profile";
import { checkForHelp } from "@/shared/safety";
import { useValue } from "@legendapp/state/react";
import { useCallback, useMemo } from "react";
import { toast } from "sonner-native";
import {
  needsNoModel,
  runAppAction,
  withLastMessage,
  type AppAction,
} from "../model/app-action";
import { createChatMessage } from "../model/chat-message";
import { useConversation } from "./hooks/useConversation";
import { useModelManager } from "./hooks/useModelManager";
import { useStreamingGeneration } from "./hooks/useStreamingGeneration";

/** Simple message validation */
function validateChatMessage(content: string) {
  return { isValid: content.trim().length > 0 };
}

/** The model answers one at a time, and what is asked in writing comes first. */
const stopVoice = () => getVoiceCall().voice?.stop();

export function useChat() {
  const conversation = useConversation();
  const model = useModelManager();
  const stream = useStreamingGeneration();
  const reasoningEnabled = useValue(() => isAbilityOn("thinking"));

  const resolveCurrentModelId = useCallback(() => {
    return model.selectedId ?? getTextEngine().getState().modelId ?? "unknown";
  }, [model.selectedId]);

  const handleGenerationError = useCallback(
    (
      conversationId: string,
      modelId: string,
      errorCode: string,
      partialContent?: string,
      partialReasoning?: string,
      messageId?: string,
    ) => {
      const hasPartial = !!partialContent?.trim() || !!partialReasoning?.trim();

      if (errorCode === "ABORTED") {
        if (hasPartial) {
          const partialMessage = createChatMessage(
            "assistant",
            `${partialContent ?? ""} [cancelado]`,
            partialReasoning,
            modelId,
          );
          if (messageId) {
            partialMessage.id = messageId;
            partialMessage._isStreaming = true;
          }
          conversation.addMessage(conversationId, partialMessage);
        }
        stream.clearStreamingState();
        return;
      }

      if (!hasPartial) {
        conversation.updateLastUserError(conversationId, errorCode);
        stream.clearStreamingState();
        return;
      }

      const errorMessage = createChatMessage(
        "assistant",
        `${partialContent ?? ""} [erro na geração]`,
        partialReasoning,
        modelId,
      );
      if (messageId) {
        errorMessage.id = messageId;
        errorMessage._isStreaming = true;
      }
      conversation.addMessage(conversationId, errorMessage);
      stream.clearStreamingState();
    },
    [conversation],
  );

  const initChat = useCallback(
    async (id: string | null) => {
      stream.clearStreamingState();
      conversation.init(id);
      await model.sync();
    },
    [conversation, model, stream],
  );

  /** Whether the person got help instead of an answer from the model. */
  const answerWithHelp = useCallback(
    (conversationId: string) => {
      const messages = conversation.getMessages(conversationId);
      const help = checkForHelp(messages);
      if (!help) return false;
      // "What did the doctor prescribe? Look in my files": only the model is
      // kept away from health questions, not the person from their own files.
      if (help.risk === "health" && needsNoModel(messages, conversationId)) {
        return false;
      }
      conversation.addMessage(conversationId, {
        ...createChatMessage("assistant", help.text),
        helpRisk: help.risk,
      });
      return true;
    },
    [conversation],
  );

  const generateAnswer = useCallback(
    async (conversationId: string, modelId: string) => {
      // Some models refuse two messages in a row from the same side
      const messages = conversation
        .getMessages(conversationId)
        .filter(({ isProactive }) => !isProactive);
      const { messages: recalled, memoryIds } = recall(
        messages,
        conversationId,
        stream.cut.conversationId === conversationId ? stream.cut.messages : 0,
      );
      const prompt = withProfile(recalled);
      const { treatment, cat } = getProfile();
      const request =
        messages.findLast(({ role }) => role === "user")?.content ?? "";
      const withoutModel = checkForHelp(messages)?.risk === "health";
      let action: AppAction | null = null;

      aiInfo(
        "INFERENCE:start",
        `conversationId=${conversationId} modelId=${modelId}`,
        { conversationId, modelId },
      );
      await stream.generate(prompt, {
        history: startWithProfile(startWithPinned(messages)),
        // A text to keep goes to the document as the model wrote it
        polish: (text) =>
          action?.kind === "ask_model" && action.onAnswer
            ? text
            : agreeWith(text, treatment, request, cat?.sex),
        conversationId,
        modelId,
        enableThinking: reasoningEnabled,
        prepare: async (signal, onSearch) => {
          action = await runAppAction(messages, conversationId, {
            withoutModel,
            signal,
            onSearch,
          });
          if (!action) return { messages: prompt };
          if (action.kind === "answer") return { answer: action.text };
          // Thinking took minutes on the phone, for text that is already there.
          return {
            messages: withLastMessage(prompt, action.prompt),
            enableThinking: false,
          };
        },
        onComplete: (text, reasoning, messageId, timings) => {
          const assistantMessage = createChatMessage(
            "assistant",
            action?.kind === "ask_model" && action.ending
              ? text.trimEnd() + action.ending(text)
              : text,
            reasoning,
            modelId,
          );
          if (messageId) {
            assistantMessage.id = messageId;
          }
          if (timings) {
            assistantMessage.timings = timings;
          }
          if (memoryIds.length > 0 && action?.kind !== "answer") {
            assistantMessage.memoryIds = memoryIds;
          }
          const documentIds =
            action?.kind === "answer"
              ? action.documentIds
              : action?.onAnswer?.(text);
          if (documentIds?.length) {
            assistantMessage.documentIds = documentIds;
          }
          aiInfo(
            "INFERENCE:end",
            `conversationId=${conversationId} modelId=${modelId}`,
            { conversationId, modelId, timings },
          );
          conversation.addMessage(conversationId, assistantMessage);
          stream.clearStreamingState();
        },
        onError: (code, partialText, partialReasoning, messageId) => {
          aiError(
            "INFERENCE:error",
            `conversationId=${conversationId} modelId=${modelId} code=${code}`,
          );
          handleGenerationError(
            conversationId,
            modelId,
            code,
            partialText,
            partialReasoning,
            messageId,
          );
        },
      });
    },
    [conversation, handleGenerationError, stream, reasoningEnabled],
  );

  const sendMessage = useCallback(
    async (content: string) => {
      const validation = validateChatMessage(content);
      if (!validation.isValid || !model.isReady) return;

      stopVoice();
      const currentModelId = resolveCurrentModelId();

      let conversationId = conversation.id;
      if (!conversationId) {
        conversationId = conversation.create(currentModelId);
      }

      const added = conversation.addMessage(
        conversationId,
        createChatMessage("user", content),
      );
      if (!added) return;

      conversation.updateLastUserError(conversationId, undefined);
      if (answerWithHelp(conversationId)) return;
      await generateAnswer(conversationId, currentModelId);
    },
    [
      answerWithHelp,
      conversation,
      generateAnswer,
      model.isReady,
      resolveCurrentModelId,
    ],
  );

  const retryLastUserMessage = useCallback(async () => {
    if (!conversation.id) return;

    stopVoice();
    const conversationId = conversation.id;
    conversation.removeLastAssistant(conversationId);

    const messages = conversation.getMessages(conversationId);
    if (!messages.some(({ role }) => role === "user")) return;

    conversation.updateLastUserError(conversationId, undefined);
    if (answerWithHelp(conversationId)) return;
    await generateAnswer(conversationId, resolveCurrentModelId());
  }, [answerWithHelp, conversation, generateAnswer, resolveCurrentModelId]);

  const cancelGeneration = useCallback(() => {
    stream.cancel();
  }, [stream]);

  const resetChatState = useCallback(() => {
    stream.cancel();
    stream.clearStreamingState();
    conversation.init(null);
  }, [conversation, stream]);

  const handleLoadModelForConversation = useCallback(
    async (conversationId: string | null) => {
      try {
        if (!conversationId) {
          await model.autoLoad();
          return;
        }

        const lastModelId = conversation.getLastModelUsedId(conversationId);
        if (lastModelId) {
          await model.load(lastModelId);
        } else {
          await model.autoLoad();
        }
      } catch (error) {
        console.error(
          "[useChat] Failed to load model for conversation:",
          error instanceof Error ? error.message : String(error),
        );
        toast.error("Ocorreu um erro ao carregar o modelo.");
      }
    },
    [conversation, model],
  );

  // Followed live, because the voice screen writes to the same conversation.
  const storedMessages = useValue(() =>
    conversation.id
      ? chatState$.conversations[conversation.id]?.messages.get()
      : undefined,
  );
  const displayMessages = useMemo(() => {
    const messages = storedMessages ?? [];
    return stream.streaming ? [...messages, stream.streaming] : messages;
  }, [storedMessages, stream.streaming]);

  const hasContent = useMemo(
    () => displayMessages.length > 0,
    [displayMessages],
  );

  const cutMessages =
    stream.cut.conversationId === conversation.id ? stream.cut.messages : 0;

  const selectedModelId = model.selectedId;
  const activeModelName = selectedModelId;

  return useMemo(
    () => ({
      conversationId: conversation.id,
      conversationTitle: conversation.title,
      isModelReady: model.isReady,
      isGenerating: stream.isGenerating,
      streamingMessage: stream.streaming,
      modelError: model.error,
      conversationError: conversation.error,
      reasoningEnabled,
      displayMessages,
      hasContent,
      cutMessages,
      activeModelName,
      selectedModelId,
      selectedWhisperModelId: model.selectedWhisperId,
      availableModels: model.available,
      isModelLoading: model.isLoading,

      initChat,
      syncModelStatus: model.sync,
      sendMessage,
      cancelGeneration,
      resetChatState,
      retryLastUserMessage,
      clearConversationError: conversation.clearError,

      handleLoadModel: model.load,
      handleLoadWhisperModel: model.loadWhisper,
      handleUnloadModel: model.unload,
      handleAutoLoadLastModel: model.autoLoad,
      handleAutoLoadWhisper: model.autoLoadWhisper,
      handleLoadModelForConversation,
      refreshModelsOnFocus: model.refresh,
    }),
    [
      conversation.id,
      conversation.title,
      conversation.error,
      model.isReady,
      model.error,
      model.available,
      model.isLoading,
      model.sync,
      model.load,
      model.loadWhisper,
      model.autoLoadWhisper,
      model.unload,
      model.autoLoad,
      model.refresh,
      stream.isGenerating,
      stream.streaming,
      reasoningEnabled,
      displayMessages,
      hasContent,
      cutMessages,
      activeModelName,
      selectedModelId,
      model.selectedWhisperId,
      initChat,
      sendMessage,
      cancelGeneration,
      resetChatState,
      retryLastUserMessage,
      conversation.clearError,
      handleLoadModelForConversation,
    ],
  );
}
