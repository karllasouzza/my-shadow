import chatState$ from "@/database/chat";
import { aiError, aiInfo } from "@/shared/ai/log";
import { getTextEngine } from "@/shared/ai/text-generation";
import { denyPendingConsents } from "@/shared/ai/tools";
import { listDocuments } from "@/shared/documents";
import { recall } from "@/shared/memory";
import { checkForHelp } from "@/shared/safety";
import { useValue } from "@legendapp/state/react";
import { useCallback, useEffect, useMemo } from "react";
import { toast } from "sonner-native";
import { createChatMessage } from "../model/chat-message";
import { chatTools, runChatTool } from "../model/chat-tools";
import { useConversation } from "./hooks/useConversation";
import { useModelManager } from "./hooks/useModelManager";
import { useStreamingGeneration } from "./hooks/useStreamingGeneration";

/** Simple message validation */
function validateChatMessage(content: string) {
  return { isValid: content.trim().length > 0 };
}

/** The documents that the Sombra wrote or changed since a moment. */
const documentsChangedSince = (moment: string): string[] =>
  listDocuments()
    .filter(({ updatedAt }) => updatedAt >= moment)
    .map(({ id }) => id);

export function useChat() {
  const conversation = useConversation();
  const model = useModelManager();
  const stream = useStreamingGeneration();
  const reasoningEnabled = useValue(chatState$.isReasoningEnabled) ?? false;

  useEffect(() => {
    if (!model.isReady) return;
    void getTextEngine().prepareTools(chatTools("", []));
  }, [model.isReady, model.selectedId]);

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
      const help = checkForHelp(conversation.getMessages(conversationId));
      if (!help) return false;
      conversation.addMessage(conversationId, {
        ...createChatMessage("assistant", help.text),
        helpRisk: help.risk,
      });
      return true;
    },
    [conversation],
  );

  const sendMessage = useCallback(
    async (content: string) => {
      const validation = validateChatMessage(content);
      if (!validation.isValid || !model.isReady) return;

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

      const messages = conversation.getMessages(conversationId);

      aiInfo(
        "INFERENCE:start",
        `conversationId=${conversationId} modelId=${currentModelId}`,
        { conversationId, modelId: currentModelId },
      );
      const { messages: prompt, memoryIds } = recall(
        messages,
        conversationId,
        stream.cut.conversationId === conversationId ? stream.cut.messages : 0,
      );
      const startedAt = new Date().toISOString();
      await stream.generate(prompt, {
        history: messages,
        conversationId,
        modelId: currentModelId,
        enableThinking: reasoningEnabled,
        tools: chatTools(conversationId, messages),
        onToolCall: (name, params) => runChatTool(conversationId, name, params),
        onComplete: (text, reasoning, messageId, timings) => {
          aiInfo(
            "INFERENCE:start",
            `conversationId=${conversationId} modelId=${currentModelId}`,
          );
          const assistantMessage = createChatMessage(
            "assistant",
            text,
            reasoning,
            currentModelId,
          );
          if (messageId) {
            assistantMessage.id = messageId;
          }
          if (timings) {
            assistantMessage.timings = timings;
          }
          if (memoryIds.length > 0) {
            assistantMessage.memoryIds = memoryIds;
          }
          const documentIds = documentsChangedSince(startedAt);
          if (documentIds.length > 0) {
            assistantMessage.documentIds = documentIds;
          }
          aiInfo(
            "INFERENCE:end",
            `conversationId=${conversationId} modelId=${currentModelId}`,
            { conversationId, modelId: currentModelId, timings },
          );
          conversation.addMessage(conversationId, assistantMessage);
          stream.clearStreamingState();
        },
        onError: (code, partialText, partialReasoning, messageId) => {
          aiError(
            "INFERENCE:error",
            `conversationId=${conversationId} modelId=${currentModelId} code=${code}`,
          );
          handleGenerationError(
            conversationId,
            currentModelId,
            code,
            partialText,
            partialReasoning,
            messageId,
          );
        },
      });
    },
    [
      answerWithHelp,
      conversation,
      handleGenerationError,
      model.isReady,
      resolveCurrentModelId,
      stream,
      reasoningEnabled,
    ],
  );

  const retryLastUserMessage = useCallback(async () => {
    if (!conversation.id) return;

    const conversationId = conversation.id;
    conversation.removeLastAssistant(conversationId);

    const messages = conversation.getMessages(conversationId);
    const lastUserIndex = messages.findLastIndex(
      (message) => message.role === "user",
    );
    if (lastUserIndex < 0) return;

    conversation.updateLastUserError(conversationId, undefined);
    if (answerWithHelp(conversationId)) return;

    const currentModelId = resolveCurrentModelId();

    aiInfo(
      "INFERENCE:start",
      `conversationId=${conversationId} modelId=${currentModelId}`,
      { conversationId, modelId: currentModelId },
    );
    const { messages: prompt, memoryIds } = recall(
      messages,
      conversationId,
      stream.cut.conversationId === conversationId ? stream.cut.messages : 0,
    );
    const startedAt = new Date().toISOString();
    await stream.generate(prompt, {
      history: messages,
      conversationId,
      modelId: currentModelId,
      enableThinking: reasoningEnabled,
      tools: chatTools(conversationId, messages),
      onToolCall: (name, params) => runChatTool(conversationId, name, params),
      onComplete: (text, reasoning, messageId, timings) => {
        const assistantMessage = createChatMessage(
          "assistant",
          text,
          reasoning,
          currentModelId,
        );
        if (messageId) {
          assistantMessage.id = messageId;
        }
        if (timings) {
          assistantMessage.timings = timings;
        }
        if (memoryIds.length > 0) {
          assistantMessage.memoryIds = memoryIds;
        }
        const documentIds = documentsChangedSince(startedAt);
        if (documentIds.length > 0) {
          assistantMessage.documentIds = documentIds;
        }
        conversation.addMessage(conversationId, assistantMessage);
        stream.clearStreamingState();
      },
      onError: (code, partialText, partialReasoning, messageId) => {
        handleGenerationError(
          conversationId,
          currentModelId,
          code,
          partialText,
          partialReasoning,
          messageId,
        );
      },
    });
  }, [
    answerWithHelp,
    conversation,
    handleGenerationError,
    resolveCurrentModelId,
    stream,
    reasoningEnabled,
  ]);

  const cancelGeneration = useCallback(() => {
    denyPendingConsents();
    stream.cancel();
  }, [stream]);

  const toggleReasoning = useCallback(() => {
    chatState$.isReasoningEnabled.set((prev) => !prev);
  }, []);

  const resetChatState = useCallback(() => {
    denyPendingConsents();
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
      toggleReasoning,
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
      toggleReasoning,
      resetChatState,
      retryLastUserMessage,
      conversation.clearError,
      handleLoadModelForConversation,
    ],
  );
}
