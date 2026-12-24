import AutoResizingInput from "@/components/ui/auto-resizing-input";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { formatDuration } from "@/features/chat/utils/format-duration";
import type { UseVoiceInputResult } from "@/features/chat/view-model/hooks/useVoiceInput";
import { useVoiceInput } from "@/features/chat/view-model/hooks/useVoiceInput";
import { cn } from "@/lib/utils";
import { AudioLines } from "lucide-react-native";
import React from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import QuickActions from "./quick-actions";
import { RecordingIndicator } from "./recording-indicator";
import { SendButton } from "./send-button";
import { VoiceInputButton } from "./voice-input-button";

interface ChatBottomBarProps {
  value: string;
  onChangeText: (text: string) => void;
  handleCancel: () => void;
  onSend: () => void;
  hasContent?: boolean;
  isGenerating?: boolean;
  isModelReady?: boolean;
  isModelLoading?: boolean;
  className?: string;

  /** Opens the live voice conversation. */
  onVoiceConversation: () => void;

  /** Optional: pass a pre-created voiceInput result (useful for testing) */
  voiceInput?: UseVoiceInputResult;

  /** Called to navigate to the model download screen */
  onNavigateToModelDownload?: () => void;
}

function ChatBottomBar({
  value,
  onChangeText,
  onSend,
  handleCancel,

  hasContent,
  isGenerating = false,
  isModelReady = true,

  className,

  isModelLoading,
  onVoiceConversation,

  voiceInput: voiceInputProp,
  onNavigateToModelDownload,
}: ChatBottomBarProps) {
  const internalVoiceInput = useVoiceInput({
    onTranscriptReady: (text) => {
      onChangeText(text);
      onSend();
    },
    onNavigateToModelDownload: onNavigateToModelDownload ?? (() => {}),
  });

  const voiceInput = voiceInputProp ?? internalVoiceInput;

  const {
    status: voiceStatus,
    partialTranscript,
    recordingDurationSeconds,
    isCancelPreview,
    errorMessage,
    onTap,
  } = voiceInput;

  const isRecording = voiceStatus === "recording";
  const isProcessing = voiceStatus === "processing";
  const showVoiceButton =
    value.trim().length === 0 && !isRecording && !isProcessing && !isGenerating;
  const isDisabled = !isModelReady || isGenerating || !value.trim();

  const handleSend = () => {
    if (isDisabled) return;
    onSend();
  };

  return (
    <View className={cn("flex gap-3 bg-transparent p-3 w-full", className)}>
      {!hasContent && isModelReady && !value && (
        <QuickActions onSelect={onChangeText} />
      )}

      <View className="flex bg-transparent p-0 w-full">
        <View className="bg-card p-1.5 pl-4 border border-border rounded-3xl">
          <View className="flex-row items-end gap-1">
            {/* Text Input — shows partial transcript (italic/dimmed) while recording */}
            <AutoResizingInput
              value={isRecording ? partialTranscript : value}
              onChangeText={isRecording ? () => {} : onChangeText}
              minHeight={24}
              placeholder={
                isGenerating
                  ? "Aguardando resposta..."
                  : !isModelReady
                    ? isModelLoading
                      ? "Preparando o modelo…"
                      : "Escolha um modelo"
                    : "Escreva para a Sombra"
              }
              placeholderTextColor={
                Platform.OS === "ios" ? "#5C5870" : undefined
              }
              editable={isModelReady && !isGenerating && !isRecording}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              accessibilityLabel="Campo de mensagem do chat"
              className={cn(
                "flex-1 bg-transparent outline-none my-2.5 text-foreground placeholder:text-muted-foreground",
                isRecording && "italic opacity-60",
              )}
            />
            {showVoiceButton || isRecording || isProcessing ? (
              <VoiceInputButton
                status={voiceStatus}
                isCancelPreview={isCancelPreview}
                onTap={onTap}
              />
            ) : (
              <SendButton
                isGenerating={isGenerating}
                hasMessage={!!value.trim() && isModelReady}
                onSend={handleSend}
                onCancel={handleCancel}
              />
            )}
            {showVoiceButton && (
              <Button
                size="icon"
                className="bg-eye active:bg-eye/80"
                onPress={onVoiceConversation}
                accessibilityLabel="Conversar por voz"
              >
                <Icon as={AudioLines} className="size-5 text-eye-foreground" />
              </Button>
            )}
          </View>
          {/* Recording status row: duration + cancel hint + indicator */}
          {isRecording && (
            <View className="flex-row items-center gap-2 pt-1">
              <RecordingIndicator
                visible={isRecording}
                cancelPreview={isCancelPreview}
              />
              <Text className="text-muted-foreground text-xs">
                {`Gravando… ${formatDuration(recordingDurationSeconds)}`}
              </Text>
              <Text className="ml-auto text-muted-foreground text-xs">
                ← Deslize para cancelar
              </Text>
            </View>
          )}

          {/* Processing indicator */}
          {isProcessing && (
            <View className="flex-row items-center gap-2 pt-1">
              <ActivityIndicator size="small" />
              <Text className="text-muted-foreground text-xs">
                Processando…
              </Text>
            </View>
          )}

          {/* Inline error message */}
          {errorMessage !== null && (
            <Text className="pt-1 text-destructive text-xs">
              {errorMessage}
            </Text>
          )}
        </View>
      </View>

      {/* No-model prompt (AlertDialog) */}
      {/* <NoModelPrompt
        visible={noModelPromptVisible}
        onConfirm={confirmModelDownload}
        onDismiss={dismissNoModelPrompt}
      /> */}
    </View>
  );
}

export default ChatBottomBar;
