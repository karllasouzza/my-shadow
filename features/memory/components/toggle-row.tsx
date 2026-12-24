import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
import { Pressable, View } from "react-native";

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** The whole row is the switch, so it is easy to hit. */
export function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: ToggleRowProps) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      accessibilityLabel={title}
      accessibilityHint={description}
      className="min-h-16 flex-row items-center gap-3 border-b border-border py-4 active:opacity-70"
    >
      <View className="flex-1 gap-0.5">
        <Text className="font-semibold">{title}</Text>
        <Text className="text-sm text-muted-foreground">{description}</Text>
      </View>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Switch checked={checked} onCheckedChange={onChange} />
      </View>
    </Pressable>
  );
}
