import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import chatState$ from "@/database/chat";
import ChatBottomBar from "@/features/chat/components/chat-bottom-bar";
import type { ChatActivity } from "@/features/chat/components/chat-cat";
import type { StreamingMessage } from "@/features/chat/view-model/hooks/useStreamingGeneration";
import { ChatOptions } from "@/features/chat/components/chat-options";
import { useCachePersistence } from "@/features/chat/view-model/hooks/useCachePersistence";
import { afterKeyboardCloses } from "@/features/chat/utils/after-keyboard-closes";
import {
  leaveConversation,
  startVoiceConversation,
} from "@/features/chat/navigation";
import {
  canExportConversations,
  exportConversation,
} from "@/features/chat/utils/export-conversation";
import { DAILY_QUESTIONS } from "@/features/widgets/daily-question";
import { useVoiceCallBarHeight } from "@/features/voice/view/voice-call-host";
import { useVoiceCall } from "@/features/voice/view-model/voice-call";
import {
  CALL_ACTIVITIES,
  spokenMessages,
} from "@/features/chat/model/spoken-messages";
import { useChat } from "@/features/chat/view-model/use-chat";
import { observer } from "@legendapp/state/react";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { EllipsisVertical } from "lucide-react-native";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { ContextNotice } from "../components/context-notice";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MessagesList } from "../components/messages-list";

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
  const callBarHeight = useVoiceCallBarHeight();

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
    // The sheet would open behind a keyboard that is still closing.
    afterKeyboardCloses(() => setOptionsOpen(true));
  }, []);

  const handleVoiceConversation = useCallback(() => {
    chat.cancelGeneration();
    startVoiceConversation(chat.conversationId);
  }, [chat]);

  const { conversationId: openId, isGenerating, initChat } = chat;

  const { isActive: isInCall, voice } = useVoiceCall();
  const callId = (isInCall && voice?.getConversationId()) || null;
  const lastCallId = useRef(callId);
  useEffect(() => {
    // The first words of a call that began here create the conversation
    if (callId && !lastCallId.current && !openId) void initChat(callId);
    lastCallId.current = callId;
  }, [callId, initChat, openId]);

  const call = callId === openId ? (voice?.state ?? null) : null;
  const spoken =
    call && !isGenerating ? spokenMessages(chat.displayMessages, call) : [];
  const hasContent = chat.hasContent || spoken.length > 0;
  // While an answer is being written, the file would come out without it.
  const canExport =
    canExportConversations && chat.hasContent && openId && !isGenerating;

  return (
    <View style={{ flex: 1 }} className="bg-background">
      <ScreenContainer
        behavior="padding"
        keyboardVerticalOffset={40 - insets.top + callBarHeight}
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

        {/* Above the list, where the cat does not cover it. */}
        <ContextNotice cutMessages={chat.cutMessages} />

        {/* Messages List (extracted) */}
        <MessagesList
          chat={{
            ...chat,
            displayMessages: [...chat.displayMessages, ...spoken],
            hasContent,
            isGenerating: isGenerating || call !== null,
          }}
          onChooseModel={openOptions}
        />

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
          hasContent={hasContent}
          callActivity={call ? CALL_ACTIVITIES[call.phase] : undefined}
          answerActivity={answerActivity(chat.streamingMessage)}
          onVoiceConversation={handleVoiceConversation}
        />
      </ScreenContainer>
      <ChatOptions
        open={optionsOpen}
        onOpenChange={setOptionsOpen}
        onNewConversation={chat.hasContent ? handleNewConversation : undefined}
        onExport={canExport ? () => void exportConversation(openId) : undefined}
        models={chat.availableModels}
        selectedModelId={chat.selectedModelId}
        selectedWhisperModelId={chat.selectedWhisperModelId}
        isLoading={chat.isModelLoading}
        error={chat.modelError}
        onSelectLlm={chat.handleLoadModel}
        onSelectWhisper={chat.handleLoadWhisperModel}
      />
    </View>
  );
});

export const ChatScreen = memo(function ChatScreen() {
  return <ChatScreenInner />;
});
