import { Text } from "@/components/ui/text";
import { CatFigure } from "@/components/cat/cat-figure";
import { Button } from "@/components/ui/button";
import { ChatMessage } from "@/database/chat/types";
import { AIBubble } from "@/features/chat/components/ai-bubble";
import { CHAT_CAT_CLEARANCE } from "@/features/chat/components/chat-cat";
import { ConversationErrorState } from "@/features/chat/components/conversation-error-state";
import { EmptyState } from "@/features/chat/components/empty-state";
import { ScrollToBottomButton } from "@/features/chat/components/scroll-to-bottom-button";
import { StreamingBubble } from "@/features/chat/components/streaming-bubble";
import { HEARD_ID } from "@/features/chat/model/spoken-messages";
import { openConversations } from "@/features/chat/navigation";
import { UserBubble } from "@/features/chat/components/user-bubble";
import { LegendList } from "@legendapp/list";
import { observer } from "@legendapp/state/react";
import { Link } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

interface MessagesListProps {
  chat: {
    conversationId: string | null;
    displayMessages: ChatMessage[];
    isGenerating: boolean;
    conversationError: string | null;
    hasContent: boolean;
    isModelReady: boolean;
    isModelLoading: boolean;
    availableModels: any[];
    reasoningEnabled: boolean;
    retryLastUserMessage?: () => void;
    clearConversationError: () => void;
  };
  onChooseModel: () => void;
}

export const MessagesList = observer(function MessagesList({
  chat,
  onChooseModel,
}: MessagesListProps) {
  const flatListRef = useRef<any>(null);
  const hasNewMessage = useRef(false);
  const [showScrollButton, setShowScrollButton] = useState(false);

  useEffect(() => {
    if (
      chat.displayMessages.length > 0 &&
      !showScrollButton &&
      chat.isGenerating
    ) {
      // The end is only known once the new message has its height.
      hasNewMessage.current = true;
    }
  }, [
    chat.displayMessages.length,
    showScrollButton,
    chat.displayMessages[chat.displayMessages.length - 1]?.createdAt,
    chat.isGenerating,
  ]);

  const handleScroll = useCallback((event: any) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;

    const contentHeight = contentSize.height;
    const visibleHeight = layoutMeasurement.height;
    const distanceFromBottom = contentHeight - contentOffset.y - visibleHeight;

    setShowScrollButton(distanceFromBottom > visibleHeight);
  }, []);

  const scrollToBottom = useCallback(() => {
    flatListRef.current?.scrollToEnd?.({ animated: true });
  }, []);

  const handleContentSizeChange = useCallback(() => {
    if (!hasNewMessage.current) return;
    hasNewMessage.current = false;
    scrollToBottom();
  }, [scrollToBottom]);

  if (chat.conversationError) {
    return (
      <View style={{ flex: 1 }}>
        <ConversationErrorState
          title={chat.conversationError}
          onBackToHistory={() => {
            chat.clearConversationError();
            openConversations();
          }}
        />
      </View>
    );
  }

  if (!chat.hasContent) {
    const hasModels = chat.availableModels.length > 0;
    return (
      <View style={{ flex: 1 }}>
        {!chat.isModelReady ? (
          <View className="flex-1 items-center justify-center px-8">
            <CatFigure pose="sleeping" height={130} />
            <Text className="mb-2 mt-6 text-center font-display text-2xl font-bold">
              {chat.isModelLoading
                ? "Estou acordando"
                : hasModels
                  ? "Escolha um modelo de IA"
                  : "Preciso de um modelo de IA"}
            </Text>
            <Text className="text-muted-foreground text-center text-base">
              {chat.isModelLoading
                ? "O modelo de IA está sendo carregado."
                : hasModels
                  ? "Ele já está no seu celular, só falta carregar."
                  : "Ele é baixado uma vez e depois funciona sem internet."}
            </Text>
            {!chat.isModelLoading &&
              (hasModels ? (
                <Button className="mt-6" onPress={onChooseModel}>
                  <Text>Escolher modelo</Text>
                </Button>
              ) : (
                <Link href="/models" asChild>
                  <Button className="mt-6">
                    <Text>Baixar modelo</Text>
                  </Button>
                </Link>
              ))}
          </View>
        ) : (
          <EmptyState />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <LegendList
        ref={flatListRef}
        data={chat.displayMessages}
        renderItem={({ item }) => {
          const msg: any = item;
          return msg._isStreaming ? (
            <StreamingBubble
              message={msg}
              isReasonEnabled={chat.reasoningEnabled}
            />
          ) : msg.role === "user" ? (
            <UserBubble
              message={msg}
              // Without it there is nothing to remember yet
              conversationId={msg.id === HEARD_ID ? null : chat.conversationId}
              onRetry={() => chat.retryLastUserMessage?.()}
            />
          ) : (
            <AIBubble
              message={msg}
              conversationId={chat.conversationId}
              onRetry={() => chat.retryLastUserMessage?.()}
              isReasonEnabled={chat.reasoningEnabled}
            />
          );
        }}
        keyExtractor={(item, index) =>
          (item as any)._key ?? `msg-${(item as any).id ?? index}`
        }
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 24,
        }}
        // Not padding: the list leaves that out when it scrolls to the end.
        ListFooterComponent={<View style={{ height: CHAT_CAT_CLEARANCE }} />}
        // Follows the answer as it grows, unless the person scrolled up.
        maintainScrollAtEnd
        // The default 0.1 plus the free space at the end.
        maintainScrollAtEndThreshold={0.25}
        onContentSizeChange={handleContentSizeChange}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
      />

      <ScrollToBottomButton
        visible={showScrollButton}
        onPress={scrollToBottom}
      />
    </View>
  );
});
