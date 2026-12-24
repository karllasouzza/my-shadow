import {
  AppModal,
  AppModalContent,
  AppModalFooter,
  AppModalHandle,
} from "@/components/molecules/app-modal";
import { Text } from "@/components/ui/text";
import { View } from "react-native";

interface ForgetDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ForgetDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: ForgetDialogProps) {
  return (
    <AppModal
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <AppModalContent>
        <AppModalHandle />
        <View className="gap-3 px-6 pb-2">
          <Text variant="h3">{title}</Text>
          <Text className="text-muted-foreground">{description}</Text>
        </View>
        <AppModalFooter
          onCancel={onClose}
          onConfirm={() => {
            onClose();
            onConfirm();
          }}
          confirmLabel={confirmLabel}
          confirmVariant="destructive"
        />
      </AppModalContent>
    </AppModal>
  );
}
