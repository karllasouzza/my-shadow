import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { listDocuments } from "@/shared/documents";
import { useValue } from "@legendapp/state/react";
import { ChevronRight, FileText } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { openDocument } from "../navigation";

/** What an answer wrote. Documents already deleted are left out. */
export function WrittenDocuments({ ids }: { ids: readonly string[] }) {
  const all = useValue(listDocuments);
  const documents = all.filter((document) => ids.includes(document.id));

  if (documents.length === 0) return null;

  return (
    <View className="rounded-3xl bg-muted px-4 py-1">
      {documents.map((document) => (
        <Pressable
          key={document.id}
          onPress={() => openDocument(document.id)}
          accessibilityRole="button"
          className="min-h-11 flex-row items-center gap-2 active:opacity-70"
        >
          <Icon as={FileText} className="size-4 text-foreground" />
          <Text className="flex-1 text-sm font-semibold">
            Guardei em “{document.title}”
          </Text>
          <Icon as={ChevronRight} className="size-4 text-muted-foreground" />
        </Pressable>
      ))}
    </View>
  );
}
