import { TopBar } from "@/components/top-bar";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useHistory } from "@/features/history/view-model/use-history";
import { observer } from "@legendapp/state/react";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";

interface RowProps {
  title: string;
  description: string;
  onPress?: () => void;
}

function Row({ title, description, onPress }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      className="min-h-16 flex-row items-center gap-3 border-b border-border py-4 active:opacity-70"
    >
      <View className="flex-1 gap-0.5">
        <Text className="font-semibold">{title}</Text>
        <Text className="text-sm text-muted-foreground">{description}</Text>
      </View>
      {onPress && (
        <Icon as={ChevronRight} className="size-5 text-muted-foreground" />
      )}
    </Pressable>
  );
}

function conversationCount(count: number): string {
  if (count === 0) return "Nenhuma guardada";
  if (count === 1) return "1 guardada neste celular";
  return `${count} guardadas neste celular`;
}

export const ControlScreen = observer(function ControlScreen() {
  const { conversations } = useHistory();

  return (
    <View className="flex-1 bg-background">
      <TopBar
        title="O que a Sombra sabe"
        showBack
        onBack={() => router.back()}
      />
      <ScrollView contentContainerClassName="px-5 pb-8">
        <Row
          title="Conversas"
          description={conversationCount(conversations.length)}
          onPress={() => router.push("/history")}
        />
        <Row
          title="Modelos de IA"
          description="Rodam dentro do celular"
          onPress={() => router.push("/models")}
        />
        <Row
          title="Pesquisa na web"
          description="Mostro o texto e pergunto antes de cada busca"
        />
        <Row title="Avisos do celular" description="Ainda não leio" />
        <Row title="Uso dos apps" description="Ainda não vejo" />
      </ScrollView>
    </View>
  );
});
