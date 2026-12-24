import { CatFigure } from "@/components/cat/cat-figure";
import { Text } from "@/components/ui/text";
import { View } from "react-native";

export function EmptyState() {
  return (
    <View className="flex-1 items-center justify-center px-8">
      <CatFigure pose="listening" height={190} animated />
      <Text className="mb-2 mt-6 text-center font-display text-2xl font-bold">
        Pode falar
      </Text>
      <Text className="text-center leading-6 text-muted-foreground">
        O que a gente conversa fica no seu celular.
      </Text>
    </View>
  );
}
