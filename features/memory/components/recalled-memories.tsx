import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { listMemories } from "@/shared/memory";
import { useValue } from "@legendapp/state/react";
import { BookmarkCheck, ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { openMemory } from "../navigation";

/** Which memories an answer read. The ones already forgotten are left out. */
export function RecalledMemories({ ids }: { ids: readonly string[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const all = useValue(listMemories);
  const memories = all.filter((memory) => ids.includes(memory.id));

  if (memories.length === 0) return null;

  return (
    <View className="rounded-3xl bg-muted px-4 py-1">
      <Pressable
        onPress={() => setIsOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        className="min-h-11 flex-row items-center gap-2 active:opacity-70"
      >
        <Icon as={BookmarkCheck} className="size-4 text-foreground" />
        <Text className="flex-1 text-sm font-semibold">
          {memories.length === 1
            ? "Lembrei de 1 coisa"
            : `Lembrei de ${memories.length} coisas`}
        </Text>
        <Icon
          as={isOpen ? ChevronUp : ChevronDown}
          className="size-4 text-muted-foreground"
        />
      </Pressable>
      {isOpen &&
        memories.map((memory) => (
          <Pressable
            key={memory.id}
            onPress={() => openMemory(memory.id)}
            accessibilityRole="button"
            className="min-h-11 justify-center border-t border-border py-2.5 active:opacity-70"
          >
            <Text>{memory.text}</Text>
          </Pressable>
        ))}
    </View>
  );
}
