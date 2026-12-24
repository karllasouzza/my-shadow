import { AbilitySwitch } from "@/components/ability-switch";
import {
  AppModal,
  AppModalContent,
  AppModalHandle,
  AppModalHeader,
} from "@/components/molecules/app-modal";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { router } from "expo-router";
import { Package, Plus } from "lucide-react-native";
import { ScrollView, View } from "react-native";
import { ModelSelector, type ModelSelectorProps } from "./model-selector";

interface ChatOptionsProps extends ModelSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Left out while the conversation is still empty. */
  onNewConversation?: () => void;
}

/** Everything about the conversation that is not reading or writing. */
export function ChatOptions({
  open,
  onOpenChange,
  onNewConversation,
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
            <AbilitySwitch ability="web" />
            <AbilitySwitch ability="files" />
            {supportsReasoning && <AbilitySwitch ability="thinking" />}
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
