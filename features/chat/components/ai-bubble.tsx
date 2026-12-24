import { useUserPreferences } from "@/context/user-preferences/context";
import { ChatMessage } from "@/database/chat/types";
import { ThinkingSection } from "@/features/chat/components/thinking-section";
import { splitLiveMarkdown } from "@/features/chat/utils/split-live-markdown";
import { getAllModels } from "@/shared/ai/text-generation/catalog";
import { CompletionOutput } from "@/shared/ai/text-generation/types";
import * as Clipboard from "expo-clipboard";
import { View } from "react-native";
import { MarkdownStream } from "react-native-markdown-stream";
import { AIBubbleFooter } from "./ai-bubble-footer";

interface AIBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
  isReasonEnabled?: boolean;
  onRetry?: () => void;
}

export function AIBubble({
  message,
  isStreaming = false,
  onRetry,
  isReasonEnabled,
}: AIBubbleProps) {
  const { colorScheme } = useUserPreferences();
  const content = message.content ?? "";
  const reasoning = message.reasoning_content ?? "";

  const { done, live } = isStreaming
    ? splitLiveMarkdown(content)
    : { done: content, live: "" };

  const hasReasoning = !!reasoning || (isStreaming && isReasonEnabled);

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

      {!!content && (
        <View className="my-3 mb-0">
          <MarkdownStream
            content={done}
            textColor={textColor}
            mutedTextColor={mutedColor}
            theme={theme}
            enableCodeCopy={!isStreaming}
            codeCopyLabel="Copiar"
          />
          {isStreaming && (
            <MarkdownStream
              content={live}
              textColor={textColor}
              mutedTextColor={mutedColor}
              theme={theme}
              enableCodeCopy={false}
            />
          )}
        </View>
      )}

      {!isStreaming && (
        <AIBubbleFooter
          modelDisplayName={modelDisplayName}
          createdAt={message.createdAt}
          timings={timings}
          onRetry={onRetry}
          onCopy={handleCopy}
        />
      )}
    </View>
  );
}
