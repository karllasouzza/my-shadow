import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import {
  MessageCircle,
  MirrorRound,
  Sun,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, View } from "react-native";

const ICONS: Record<string, LucideIcon> = {
  index: Sun,
  conversar: MessageCircle,
  espelho: MirrorRound,
};

export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  return (
    <View className="bg-background px-3 pb-3 pt-2">
      <View
        accessibilityRole="tablist"
        className="flex-row gap-1 rounded-3xl border border-border bg-card p-1.5"
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const label = descriptors[route.key].options.title ?? route.name;

          const handlePress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          return (
            <Pressable
              key={route.key}
              onPress={handlePress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              className={cn(
                "min-h-14 flex-1 items-center justify-center gap-1 rounded-2xl",
                focused ? "bg-primary" : "active:bg-muted",
              )}
            >
              <Icon
                as={ICONS[route.name]}
                className={cn(
                  "size-5",
                  focused ? "text-primary-foreground" : "text-muted-foreground",
                )}
              />
              <Text
                className={cn(
                  "text-sm font-semibold",
                  focused ? "text-primary-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
