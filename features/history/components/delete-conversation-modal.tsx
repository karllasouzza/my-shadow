import {
    AppModal,
    AppModalContent,
    AppModalFooter,
    AppModalHandle,
    AppModalHeader,
} from "@/components/molecules/app-modal";
import { Text } from "@/components/ui/text";
import { ChatConversation } from "@/database/chat/types";
import { listDocumentsFrom } from "@/shared/documents";
import { countFromConversation } from "@/shared/memory";
import { useValue } from "@legendapp/state/react";
import React from "react";
import { View } from "react-native";

interface DeleteConversationModalProps {
  open: boolean;
  conversation: ChatConversation | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function DeleteConversationModal({
  open,
  conversation,
  onOpenChange,
  onConfirm,
}: DeleteConversationModalProps) {
  const memoryCount = useValue(() =>
    conversation ? countFromConversation(conversation.id) : 0,
  );
  const documentCount = useValue(() =>
    conversation ? listDocumentsFrom(conversation.id).length : 0,
  );

  return (
    <AppModal open={open} onOpenChange={onOpenChange}>
      <AppModalContent>
        <AppModalHandle />
        <AppModalHeader
          title={
            conversation?.title
              ? `Excluir: ${conversation.title}`
              : "Excluir Conversa"
          }
        />
        <View className="px-6 gap-4">
          <Text className="text-muted-foreground">
            Tem certeza que deseja excluir "{conversation?.title}"? Esta ação
            não pode ser desfeita.
          </Text>
          {memoryCount > 0 && (
            <Text>
              {memoryCount === 1
                ? "A lembrança que veio dela também será apagada."
                : `As ${memoryCount} lembranças que vieram dela também serão apagadas.`}
            </Text>
          )}
          {documentCount > 0 && (
            <Text>
              {documentCount === 1
                ? "O documento escrito nela também será apagado."
                : `Os ${documentCount} documentos escritos nela também serão apagados.`}
            </Text>
          )}
        </View>
        <AppModalFooter
          onCancel={() => onOpenChange(false)}
          cancelLabel="Cancelar"
          onConfirm={() => {
            onConfirm();
            onOpenChange(false);
          }}
          confirmLabel="Excluir"
          confirmVariant="destructive"
        />
      </AppModalContent>
    </AppModal>
  );
}
