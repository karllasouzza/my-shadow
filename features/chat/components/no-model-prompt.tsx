import {
  AppModal,
  AppModalContent,
  AppModalHandle,
  AppModalHeader,
} from "@/components/molecules/app-modal";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { View } from "react-native";

interface NoModelPromptProps {
  visible: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

/** Shown when the microphone is used before there is a model that listens. */
export function NoModelPrompt({
  visible,
  onConfirm,
  onDismiss,
}: NoModelPromptProps) {
  return (
    <AppModal
      open={visible}
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <AppModalContent>
        <AppModalHandle />
        <AppModalHeader title="Preciso de um modelo para ouvir" />
        <View className="gap-3 px-5 pb-4">
          <Text className="mb-2 text-center text-muted-foreground">
            Ele é baixado uma vez e depois funciona sem internet, dentro do seu
            celular.
          </Text>
          <Button onPress={onConfirm}>
            <Text>Escolher modelo</Text>
          </Button>
          <Button variant="outline" onPress={onDismiss}>
            <Text>Agora não</Text>
          </Button>
        </View>
      </AppModalContent>
    </AppModal>
  );
}
