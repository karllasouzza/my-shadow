/**
 * T016: Empty history state component
 */
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { CatFigure } from "@/components/cat/cat-figure";
import { startConversation } from "@/features/chat/navigation";
import { View } from "react-native";

export function EmptyHistory() {
  return (
    <View className="flex-1 items-center justify-center px-8">
      <CatFigure pose="sleeping" height={120} />
      <Text className="text-foreground mb-2 mt-6 text-center font-display text-2xl font-bold">
        Nenhuma conversa ainda
      </Text>
      <Text className="text-center text-muted-foreground text-base">
        O que a gente conversar fica guardado aqui.
      </Text>
      <Button
        variant="default"
        className="mt-6"
        onPress={startConversation}
      >
        <Text className="text-primary-foreground font-semibold">
          Nova conversa
        </Text>
      </Button>
    </View>
  );
}
