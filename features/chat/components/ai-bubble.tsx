import { Text } from "@/components/ui/text";
import { useUserPreferences } from "@/context/user-preferences/context";
import { ChatMessage } from "@/database/chat/types";
import { StreamingIndicator } from "@/features/chat/components/streaming-indicator";
import { ThinkingSection } from "@/features/chat/components/thinking-section";
import { getAllModels } from "@/shared/ai/text-generation/catalog";
import { areDocumentsAvailable } from "@/shared/documents";
import { CompletionOutput } from "@/shared/ai/text-generation/types";
import { WrittenDocuments } from "@/features/documents/components/written-documents";
import { saveAnswer } from "@/features/documents/utils/save-answer";
import { RecalledMemories } from "@/features/memory/components/recalled-memories";
import * as Clipboard from "expo-clipboard";
import { useMemo } from "react";
import { View } from "react-native";
import { MarkdownStream } from "react-native-markdown-stream";
import { AIBubbleFooter } from "./ai-bubble-footer";
import { HelpContacts } from "./help-contacts";

interface AIBubbleProps {
  message: ChatMessage;
  conversationId?: string | null;
  isStreaming?: boolean;
  isReasonEnabled?: boolean;
  onRetry?: () => void;
}

export function AIBubble({
  message,
  conversationId,
  isStreaming = false,
  onRetry,
  isReasonEnabled,
}: AIBubbleProps) {
  const { colorScheme } = useUserPreferences();
  const content = message.content ?? "";
  const reasoning = message.reasoning_content ?? "";

  const lines = useMemo(() => {
    if (!isStreaming) return { completed: content, current: "" };
    const allLines = content.split("\n");
    const current = allLines.pop() ?? "";
    const completed = allLines.join("\n");
    return { completed, current };
  }, [content, isStreaming]);

  const hasReasoning = !!reasoning || (isStreaming && isReasonEnabled);
  const hasContent = !!content || isStreaming;

  const modelDisplayName = message.modelId
    ? (getAllModels().find((m) => m.id === message.modelId)?.displayName ??
      message.modelId)
    : null;

  const timings = message.timings as CompletionOutput["timings"] | undefined;

  const textColor = colorScheme === "dark" ? "#F2F0FB" : "#15131C";
  const mutedColor = colorScheme === "dark" ? "#ABA6C2" : "#5C5870";

  const theme = {
    base: colorScheme as "light" | "dark",
    colors: { textColor, mutedTextColor: mutedColor },
  };

  const handleCopy = async () => {
    const text = reasoning || content;
    if (!text) return;
    await Clipboard.setStringAsync(text);
  };

  return (
    <View className="flex gap-2 self-start max-w-[100%] w-full my-6">
      {hasReasoning && (
        <ThinkingSection
          reasoning_content={reasoning}
          isStreaming={isStreaming}
        />
      )}

      {hasContent && (
        <View className="my-3 mb-0">
          {!content && isStreaming ? (
            <StreamingIndicator />
          ) : isStreaming ? (
            <View>
              {lines.completed.length > 0 && (
                <MarkdownStream
                  content={lines.completed}
                  textColor={textColor}
                  mutedTextColor={mutedColor}
                  theme={theme}
                  enableCodeCopy={false}
                />
              )}
              <Text
                className="text-base leading-relaxed"
                style={{ color: textColor }}
              >
                {lines.current}
                <Text className="opacity-50">▊</Text>
              </Text>
            </View>
          ) : (
            <MarkdownStream
              content={content}
              textColor={textColor}
              mutedTextColor={mutedColor}
              theme={theme}
              enableCodeCopy
              codeCopyLabel="Copiar"
            />
          )}
        </View>
      )}

      {message.helpRisk && <HelpContacts risk={message.helpRisk} />}

      {!isStreaming && message.memoryIds && (
        <RecalledMemories ids={message.memoryIds} />
      )}
      {!isStreaming && message.documentIds && (
        <WrittenDocuments ids={message.documentIds} />
      )}

      {!isStreaming && (
        <AIBubbleFooter
          modelDisplayName={modelDisplayName}
          createdAt={message.createdAt}
          timings={timings}
          onRetry={message.helpRisk ? undefined : onRetry}
          onCopy={handleCopy}
          onSave={
            conversationId && content && areDocumentsAvailable
              ? () => saveAnswer(content, conversationId)
              : undefined
          }
        />
      )}
    </View>
  );
}
