import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FilePlus } from "lucide-react-native";
import React from "react";
import { View } from "react-native";

type ActionProps = {
  onRetry?: () => void;
  onCopy?: () => void;
  onSave?: () => void;
};
export function AIBubbleAction({ onRetry, onCopy, onSave }: ActionProps) {
  if (!onRetry && !onCopy && !onSave) return null;
  return (
    <View className="w-full flex flex-row gap-2">
      {onRetry && (
        <Button variant="ghost" size="icon" onPress={onRetry}>
          <Icon
            as={require("lucide-react-native").RefreshCw}
            className="size-4 text-muted-foreground"
          />
        </Button>
      )}

      {onCopy && (
        <Button variant="ghost" size="icon" onPress={onCopy}>
          <Icon
            as={require("lucide-react-native").Copy}
            className="size-4 text-muted-foreground"
          />
        </Button>
      )}

      {onSave && (
        <Button
          variant="ghost"
          size="icon"
          onPress={onSave}
          accessibilityLabel="Guardar em um documento"
        >
          <Icon as={FilePlus} className="size-4 text-muted-foreground" />
        </Button>
      )}
    </View>
  );
}
