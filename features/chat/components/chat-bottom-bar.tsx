import AutoResizingInput from "@/components/ui/auto-resizing-input";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { formatDuration } from "@/features/chat/utils/format-duration";
import type { UseVoiceInputResult } from "@/features/chat/view-model/hooks/useVoiceInput";
import { useVoiceInput } from "@/features/chat/view-model/hooks/useVoiceInput";
import { cn } from "@/lib/utils";
import { getCat } from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { AudioLines } from "lucide-react-native";
import { router } from "expo-router";
import React from "react";
import { Platform, View } from "react-native";
import { ChatCat, type ChatActivity } from "./chat-cat";
import { NoModelPrompt } from "./no-model-prompt";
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

  /** What the answer being written is doing now. */
  answerActivity?: ChatActivity;
  /** What the cat does in a voice conversation about this same chat. */
  callActivity?: ChatActivity;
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
  answerActivity,
  callActivity,
  onVoiceConversation,

  voiceInput: voiceInputProp,
  onNavigateToModelDownload,
}: ChatBottomBarProps) {
  const cat = useValue(getCat);
  const internalVoiceInput = useVoiceInput({
    onTranscriptReady: (text) => {
      // Written in the field and not sent, so the person can check it first.
      onChangeText(text);
    },
    onNavigateToModelDownload:
      onNavigateToModelDownload ?? (() => router.push("/models")),
  });

  const voiceInput = voiceInputProp ?? internalVoiceInput;

  const {
    status: voiceStatus,
    partialTranscript,
    recordingDurationSeconds,
    isCancelPreview,
    errorMessage,
    noModelPromptVisible,
    onTap,
    confirmModelDownload,
    dismissNoModelPrompt,
  } = voiceInput;

  const isRecording = voiceStatus === "recording";
  const isProcessing = voiceStatus === "processing";
  const isPreparing = voiceStatus === "preparing";
  const isVoiceBusy = isPreparing || isRecording || isProcessing;
  const showVoiceButton =
    value.trim().length === 0 && !isVoiceBusy && !isGenerating;
  const isDisabled = !isModelReady || isGenerating || !value.trim();

  const handleSend = () => {
    if (isDisabled) return;
    onSend();
  };

  const activity: ChatActivity = isGenerating
    ? (answerActivity ?? "thinking")
    : isRecording
      ? "listening"
      : (callActivity ?? (value ? "reading" : "resting"));

  return (
    <View
      className={cn(
        "flex gap-3 bg-transparent p-3 w-full",
        // The messages run down to the text field, behind the cat.
        hasContent && "pt-0",
        className,
      )}
    >
      {!hasContent && isModelReady && !value && (
        <QuickActions onSelect={onChangeText} />
      )}

      <View className="flex bg-transparent p-0 w-full">
        {hasContent && <ChatCat activity={activity} />}
        <View className="bg-card p-1.5 pl-4 border border-border rounded-3xl">
          <View className="flex-row items-end gap-1">
            {/* Text Input — shows partial transcript (italic/dimmed) while recording */}
            <AutoResizingInput
              value={isVoiceBusy ? partialTranscript : value}
              onChangeText={isVoiceBusy ? () => {} : onChangeText}
              minHeight={24}
              placeholder={
                isGenerating
                  ? "Aguardando resposta…"
                  : isPreparing
                    ? "Preparando a escuta…"
                    : isRecording
                      ? "Pode falar"
                      : isProcessing
                        ? "Entendendo o que você disse…"
                        : !isModelReady
                          ? isModelLoading
                            ? "Preparando o modelo…"
                            : "Escolha um modelo"
                          : `Escreva para ${cat.the}`
              }
              placeholderTextColor={
                Platform.OS === "ios" ? "#5C5870" : undefined
              }
              editable={isModelReady && !isGenerating && !isVoiceBusy}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              accessibilityLabel="Campo de mensagem do chat"
              className={cn(
                "flex-1 bg-transparent outline-none my-2.5 text-foreground placeholder:text-muted-foreground",
                isRecording && "italic opacity-60",
              )}
            />
            {showVoiceButton || isVoiceBusy ? (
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
            <View className="flex-row items-center gap-2 pb-2">
              <RecordingIndicator
                visible={isRecording}
                cancelPreview={isCancelPreview}
              />
              <Text className="text-muted-foreground text-xs">
                {`Gravando… ${formatDuration(recordingDurationSeconds)}`}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto"
                onPress={voiceInput.cancel}
                accessibilityLabel="Descartar gravação"
              >
                <Text>Descartar</Text>
              </Button>
            </View>
          )}

          {/* Inline error message */}
          {errorMessage !== null && (
            <Text className="pb-2 text-destructive text-sm">
              {errorMessage}
            </Text>
          )}
        </View>
      </View>

      <NoModelPrompt
        visible={noModelPromptVisible}
        onConfirm={confirmModelDownload}
        onDismiss={dismissNoModelPrompt}
      />
    </View>
  );
}

export default ChatBottomBar;
