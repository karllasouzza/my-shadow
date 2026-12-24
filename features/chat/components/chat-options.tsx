import {
  AppModal,
  AppModalContent,
  AppModalHandle,
  AppModalHeader,
} from "@/components/molecules/app-modal";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
import { router } from "expo-router";
import { FileDown, Package, Plus } from "lucide-react-native";
import { ScrollView, View } from "react-native";
import { ModelSelector, type ModelSelectorProps } from "./model-selector";

interface ChatOptionsProps extends ModelSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Left out while the conversation is still empty. */
  onNewConversation?: () => void;
  /** Left out when there is nothing to export yet. */
  onExport?: () => void;
  reasoningEnabled: boolean;
  onToggleReasoning: () => void;
}

/** Everything about the conversation that is not reading or writing. */
export function ChatOptions({
  open,
  onOpenChange,
  onNewConversation,
  onExport,
  reasoningEnabled,
  onToggleReasoning,
  ...modelSelector
}: ChatOptionsProps) {
  const supportsReasoning = modelSelector.models.some(
    ({ id, supportsReasoning }) =>
      id === modelSelector.selectedModelId && supportsReasoning,
  );

  const closeAnd = (action: () => void) => () => {
    onOpenChange(false);
    action();
  };

  return (
    <AppModal open={open} onOpenChange={onOpenChange}>
      <AppModalContent>
        <AppModalHandle />
        <AppModalHeader title="Opções da conversa" />
        <ScrollView className="max-h-[70vh] px-5">
          <View className="gap-3 pb-4">
            {onNewConversation && (
              <Button onPress={closeAnd(onNewConversation)}>
                <Icon as={Plus} className="size-5 text-primary-foreground" />
                <Text>Nova conversa</Text>
              </Button>
            )}
            {onExport && (
              <View className="gap-1.5">
                <Button variant="outline" onPress={closeAnd(onExport)}>
                  <Icon as={FileDown} className="size-5 text-foreground" />
                  <Text>Exportar conversa</Text>
                </Button>
                <Text className="px-1 text-sm text-muted-foreground">
                  Salva um arquivo de texto onde você escolher. Ele sai sem a
                  proteção do app: quem abrir o arquivo consegue ler tudo.
                </Text>
              </View>
            )}
            {supportsReasoning && (
              <View className="min-h-16 flex-row items-center gap-4">
                <View className="flex-1 gap-0.5">
                  <Text className="font-semibold">
                    Pensar antes de responder
                  </Text>
                  <Text className="text-sm text-muted-foreground">
                    A resposta demora mais.
                  </Text>
                </View>
                <Switch
                  checked={reasoningEnabled}
                  onCheckedChange={onToggleReasoning}
                  accessibilityLabel="Pensar antes de responder"
                />
              </View>
            )}
            <ModelSelector {...modelSelector} />
            <Button
              variant="outline"
              onPress={closeAnd(() => router.push("/models"))}
            >
              <Icon as={Package} className="size-5 text-foreground" />
              <Text>Baixar ou apagar modelos</Text>
            </Button>
          </View>
        </ScrollView>
      </AppModalContent>
    </AppModal>
  );
}
