import { removeDocument } from "@/features/documents/utils/remove-document";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useUserPreferences } from "@/context/user-preferences/context";
import { openConversation } from "@/features/chat/navigation";
import { ForgetDialog } from "@/features/memory/components/forget-dialog";
import { relativeDay } from "@/features/memory/utils/memory-labels";
import { getDocument, undoDocumentChange } from "@/shared/documents";
import { useValue } from "@legendapp/state/react";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { MarkdownStream } from "react-native-markdown-stream";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { toast } from "sonner-native";
import { documentFailure } from "../utils/document-labels";

export function DocumentScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useUserPreferences();
  const document = useValue(() => getDocument(id));
  const [isDeleting, setIsDeleting] = useState(false);

  if (!document) {
    return (
      <View className="flex-1 bg-background">
        <TopBar title="Documento" showBack onBack={() => router.back()} />
        <Text className="px-5 py-8 text-center text-muted-foreground">
          Esse documento foi apagado.
        </Text>
      </View>
    );
  }

  const isDark = colorScheme === "dark";
  const textColor = isDark ? "#F2F0FB" : "#15131C";
  const mutedTextColor = isDark ? "#ABA6C2" : "#5C5870";

  const copy = async () => {
    await Clipboard.setStringAsync(document.text);
    toast.success("Copiado.");
  };

  const undo = () => {
    const result = undoDocumentChange(id);
    if (!result.ok) toast.error(documentFailure(result.reason));
  };

  return (
    <View className="flex-1 bg-background">
      <TopBar title="Documento" showBack onBack={() => router.back()} />
      <ScrollView
        contentContainerClassName="gap-6 px-5 pt-2"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        <View className="gap-1">
          <Text variant="h3" selectable>
            {document.title}
          </Text>
          <Text className="text-sm text-muted-foreground">
            Mudou {relativeDay(document.updatedAt)}
          </Text>
        </View>

        <MarkdownStream
          content={document.text}
          textColor={textColor}
          mutedTextColor={mutedTextColor}
          theme={{
            base: isDark ? "dark" : "light",
            colors: { textColor, mutedTextColor },
          }}
        />

        <View className="gap-3">
          <Button onPress={copy}>
            <Text>Copiar texto</Text>
          </Button>
          {document.previousText !== undefined && (
            <Button variant="outline" onPress={undo}>
              <Text>Trocar pela versão anterior</Text>
            </Button>
          )}
          <Button
            variant="outline"
            onPress={() => openConversation(document.conversationId)}
          >
            <Text>Ver a conversa</Text>
          </Button>
          <Button
            variant="outline"
            className="border-destructive"
            onPress={() => setIsDeleting(true)}
          >
            <Text className="text-destructive">Apagar documento</Text>
          </Button>
          <Text className="text-center text-sm text-muted-foreground">
            Ele também some se você apagar a conversa.
          </Text>
        </View>
      </ScrollView>
      <ForgetDialog
        open={isDeleting}
        title="Apagar este documento?"
        description="As mensagens continuam na conversa. Não dá para desfazer."
        confirmLabel="Apagar"
        onConfirm={() => {
          router.back();
          removeDocument(id);
        }}
        onClose={() => setIsDeleting(false)}
      />
    </View>
  );
}
