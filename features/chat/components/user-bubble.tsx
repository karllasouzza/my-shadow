import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ChatMessage } from "@/database/chat/types";
import { RememberAction } from "@/features/memory/components/remember-action";
import { AlertCircle } from "lucide-react-native";
import React from "react";
import { View } from "react-native";

interface UserBubbleProps {
  message: ChatMessage;
  conversationId: string | null;
  onRetry?: () => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: "Mensagem inválida.",
  MODEL_NOT_LOADED: "Nenhum modelo carregado.",
  CONVERSATION_LOAD_FAILED: "Falha ao carregar conversa.",
  MESSAGE_TOO_LONG:
    "Esta mensagem é longa demais para o modelo. Envie um texto menor.",
  GENERATION_FAILED: "Falha ao gerar resposta.",
  OOM: "Memória insuficiente. Use um modelo menor ou feche outros apps.",
};

export function UserBubble({
  message,
  conversationId,
  onRetry,
}: UserBubbleProps) {
  const errorMsg = message.errorCode
    ? ERROR_MESSAGES[message.errorCode] || "Erro ao processar mensagem."
    : null;

  return (
    <View className="self-end max-w-[85%]">
      <View className="bg-wall rounded-3xl rounded-br-md px-4 py-3">
        <Text className="text-wall-foreground text-base" selectable>
          {message.content}
        </Text>
      </View>

      {/* Error indicator attached to user message */}
      {errorMsg && (
        <View className="bg-destructive/10 border border-destructive rounded-lg p-3 mt-2">
          <View className="flex-row items-center gap-2 mb-2">
            <Icon as={AlertCircle} className="size-4 text-destructive" />
            <Text className="text-destructive text-xs font-semibold flex-1">
              {errorMsg}
            </Text>
          </View>
          {onRetry && (
            <Button
              variant="outline"
              size="sm"
              onPress={onRetry}
              className="self-start"
            >
              <Text className="text-xs">Tentar novamente</Text>
            </Button>
          )}
        </View>
      )}

      <View className="mt-1 flex-row items-center gap-1 self-end">
        {conversationId && (
          <RememberAction message={message} conversationId={conversationId} />
        )}
        <Text className="text-muted-foreground text-xs px-1">
          {formatTime(message.createdAt ?? new Date().toISOString())}
        </Text>
      </View>
    </View>
  );
}

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}
