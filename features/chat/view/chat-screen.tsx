import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import chatState$ from "@/database/chat";
import ChatBottomBar from "@/features/chat/components/chat-bottom-bar";
import type { ChatActivity } from "@/features/chat/components/chat-cat";
import type { StreamingMessage } from "@/features/chat/view-model/hooks/useStreamingGeneration";
import { ChatOptions } from "@/features/chat/components/chat-options";
import { useCachePersistence } from "@/features/chat/view-model/hooks/useCachePersistence";
import {
  leaveConversation,
  startVoiceConversation,
} from "@/features/chat/navigation";
import {
  canExportConversations,
  exportConversation,
} from "@/features/chat/utils/export-conversation";
import { DAILY_QUESTIONS } from "@/features/widgets/daily-question";
import { useChat } from "@/features/chat/view-model/use-chat";
import { observer } from "@legendapp/state/react";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { EllipsisVertical } from "lucide-react-native";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { ContextNotice } from "../components/context-notice";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FileAccessConsent } from "../components/file-access-consent";
import { MessagesList } from "../components/messages-list";
import { WebSearchConsent } from "../components/web-search-consent";

function answerActivity(
  answer: StreamingMessage | null,
): ChatActivity | undefined {
  if (!answer) return undefined;
  if (answer._isUsingTool) return "searching";
  return answer.content ? "writing" : "thinking";
}

function conversationExists(id: string): boolean {
  return !!chatState$.conversations.peek()?.[id];
}

const ChatScreenInner = observer(function ChatScreenInner() {
  const ScreenContainer = KeyboardAvoidingView;

  const chat = useChat();
  useCachePersistence();
  const [inputText, setInputText] = useState("");
  const [optionsOpen, setOptionsOpen] = useState(false);

  const insets = useSafeAreaInsets();

  const { conversationId, openedAt, pergunta } = useLocalSearchParams<{
    conversationId?: string;
    openedAt?: string;
    pergunta?: string;
  }>();
  const request = `${conversationId ?? ""}:${openedAt ?? ""}`;

  const chatRef = useRef(chat);
  useEffect(() => {
    chatRef.current = chat;
  });
  const handledRequest = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      const open = async () => {
        const current = chatRef.current;
        let targetId = conversationId || null;

        if (handledRequest.current === request) {
          // Coming back to the tab keeps the conversation and any answer still
          // being written, unless the conversation was deleted meanwhile.
          targetId = current.conversationId;
          if (targetId && !conversationExists(targetId)) {
            current.resetChatState();
            targetId = null;
          }
          if (current.isGenerating) return;
        } else {
          handledRequest.current = request;
          current.resetChatState();
          if (targetId && !conversationExists(targetId)) targetId = null;
          const question = DAILY_QUESTIONS.find((known) => known === pergunta);
          if (question) setInputText(`${question} `);
          if (targetId) await current.initChat(targetId);
        }

        await current.handleLoadModelForConversation(targetId);
        await current.syncModelStatus();
        current.refreshModelsOnFocus();
      };
      open();
    }, [conversationId, pergunta, request]),
  );

  const handleNewConversation = useCallback(() => {
    chat.resetChatState();
  }, []);

  const openOptions = useCallback(() => {
    if (!Keyboard.isVisible()) {
      setOptionsOpen(true);
      return;
    }
    // The sheet would open behind a keyboard that is still closing.
    const hidden = Keyboard.addListener("keyboardDidHide", () => {
      hidden.remove();
      setOptionsOpen(true);
    });
    Keyboard.dismiss();
  }, []);

  const handleVoiceConversation = useCallback(() => {
    chat.cancelGeneration();
    startVoiceConversation(chat.conversationId);
  }, [chat]);

  const { conversationId: openId, isGenerating } = chat;
  // While an answer is being written, the file would come out without it.
  const canExport =
    canExportConversations && chat.hasContent && openId && !isGenerating;

  return (
    <View style={{ flex: 1 }} className="bg-background">
      <ScreenContainer
        behavior="padding"
        keyboardVerticalOffset={40 - insets.top}
        style={{
          flex: 1,
          gap: 0,
        }}
      >
        <TopBar
          title={chat.hasContent ? chat.conversationTitle : "Nova conversa"}
          showBack
          onBack={leaveConversation}
          rightAction={
            <Button
              variant="ghost"
              size="icon"
              onPress={openOptions}
              accessibilityLabel="Opções da conversa"
            >
              <Icon as={EllipsisVertical} className="size-5 text-foreground" />
            </Button>
          }
        />

        {/* Messages List (extracted) */}
        <MessagesList chat={chat} onChooseModel={openOptions} />
        <ContextNotice cutMessages={chat.cutMessages} />

        {/* Chat Bottom Bar */}
        <ChatBottomBar
          value={inputText}
          onChangeText={setInputText}
          onSend={() => {
            chat.sendMessage(inputText.trim());
            setInputText("");
          }}
          handleCancel={chat.cancelGeneration}
          isGenerating={chat.isGenerating}
          isModelReady={chat.isModelReady}
          isModelLoading={chat.isModelLoading}
          hasContent={chat.hasContent}
          answerActivity={answerActivity(chat.streamingMessage)}
          onVoiceConversation={handleVoiceConversation}
        />
      </ScreenContainer>
      <ChatOptions
        open={optionsOpen}
        onOpenChange={setOptionsOpen}
        onNewConversation={chat.hasContent ? handleNewConversation : undefined}
        onExport={canExport ? () => void exportConversation(openId) : undefined}
        reasoningEnabled={chat.reasoningEnabled}
        onToggleReasoning={chat.toggleReasoning}
        models={chat.availableModels}
        selectedModelId={chat.selectedModelId}
        selectedWhisperModelId={chat.selectedWhisperModelId}
        isLoading={chat.isModelLoading}
        error={chat.modelError}
        onSelectLlm={chat.handleLoadModel}
        onSelectWhisper={chat.handleLoadWhisperModel}
      />
      <WebSearchConsent />
      <FileAccessConsent />
    </View>
  );
});

export const ChatScreen = memo(function ChatScreen() {
  return <ChatScreenInner />;
});
