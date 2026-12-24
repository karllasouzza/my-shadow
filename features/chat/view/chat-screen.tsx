import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import chatState$ from "@/database/chat";
import ChatBottomBar from "@/features/chat/components/chat-bottom-bar";
import { useCachePersistence } from "@/features/chat/view-model/hooks/useCachePersistence";
import { startVoiceConversation } from "@/features/chat/navigation";
import { DAILY_QUESTIONS } from "@/features/widgets/daily-question";
import { useChat } from "@/features/chat/view-model/use-chat";
import { observer } from "@legendapp/state/react";
import { Link, useFocusEffect, useLocalSearchParams } from "expo-router";
import { AudioLines } from "lucide-react-native";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { ContextNotice } from "../components/context-notice";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MessagesList } from "../components/messages-list";
import { WebSearchConsent } from "../components/web-search-consent";

function conversationExists(id: string): boolean {
  return !!chatState$.conversations.peek()?.[id];
}

const ChatScreenInner = observer(function ChatScreenInner() {
  const ScreenContainer = KeyboardAvoidingView;

  const chat = useChat();
  useCachePersistence();
  const [inputText, setInputText] = useState("");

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

  const handleVoiceConversation = useCallback(() => {
    chat.cancelGeneration();
    startVoiceConversation(chat.conversationId);
  }, [chat]);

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
          title={chat.hasContent ? chat.conversationTitle : "Conversar"}
          rightAction={
            <>
              <Button
                variant="ghost"
                size="icon"
                onPress={handleVoiceConversation}
                accessibilityLabel="Conversar por voz"
              >
                <Icon as={AudioLines} className="size-5 text-foreground" />
              </Button>
              <Link href="/models" asChild>
                <Button variant="ghost" size="sm">
                  <Icon
                    as={require("lucide-react-native").Package}
                    className="stroke-2 p-0 size-5 text-muted-foreground"
                  />
                </Button>
              </Link>
              {chat.hasContent && (
                <Button
                  variant="ghost"
                  size="icon"
                  onPress={handleNewConversation}
                  accessibilityLabel="Iniciar nova conversa"
                >
                  <Icon
                    as={require("lucide-react-native").Plus}
                    className="stroke-2 p-0 size-6 text-foreground"
                  />
                </Button>
              )}
            </>
          }
          leftAction={
            <Link href="/history" asChild>
              <Button
                variant="ghost"
                size="icon"
                accessibilityLabel="Ver histórico de conversas"
              >
                <Icon
                  as={require("lucide-react-native").TextAlignStart}
                  className="stroke-2 p-0 size-5 text-muted-foreground"
                />
              </Button>
            </Link>
          }
        />

        {/* Messages List (extracted) */}
        <MessagesList chat={chat} />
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
          // Model selector props
          selectedModel={chat.selectedModelId}
          selectedWhisperModel={chat.selectedWhisperModelId}
          availableModels={chat.availableModels}
          handleModelSelect={chat.handleLoadModel}
          handleWhisperModelSelect={chat.handleLoadWhisperModel}
          modelError={chat.modelError}
          hasContent={chat.hasContent}
          // Reasoning toggle props
          reasoningEnabled={chat.reasoningEnabled}
          toggleReasoning={chat.toggleReasoning}
        />
      </ScreenContainer>
      <WebSearchConsent />
    </View>
  );
});

export const ChatScreen = memo(function ChatScreen() {
  return <ChatScreenInner />;
});
