import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import chatState$ from "@/database/chat";
import ChatBottomBar from "@/features/chat/components/chat-bottom-bar";
import { useChat } from "@/features/chat/view-model/use-chat";
import { observer } from "@legendapp/state/react";
import { Link, useFocusEffect, useLocalSearchParams } from "expo-router";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MessagesList } from "../components/messages-list";
import { WebSearchConsent } from "../components/web-search-consent";

function conversationExists(id: string): boolean {
  return !!chatState$.conversations.peek()?.[id];
}

const ChatScreenInner = observer(function ChatScreenInner() {
  const ScreenContainer = KeyboardAvoidingView;

  const chat = useChat();
  const [inputText, setInputText] = useState("");

  const insets = useSafeAreaInsets();

  const { conversationId, openedAt } = useLocalSearchParams<{
    conversationId?: string;
    openedAt?: string;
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
          if (targetId) await current.initChat(targetId);
        }

        await current.handleLoadModelForConversation(targetId);
        await current.syncModelStatus();
        current.refreshModelsOnFocus();
      };
      open();
    }, [conversationId, request]),
  );

  const handleNewConversation = useCallback(() => {
    chat.resetChatState();
  }, []);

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
