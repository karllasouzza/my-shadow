import { Text } from "@/components/ui/text";
import { Link, Stack } from "expo-router";
import { View } from "react-native";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Tela não encontrada" }} />
      <View className="flex-1 bg-background items-center justify-center p-6">
        <Text className="text-foreground font-display text-2xl font-bold mb-4">
          Esta tela não existe.
        </Text>
        <Link href="/" className="text-primary">
          <Text className="text-primary text-lg">Voltar para Hoje</Text>
        </Link>
      </View>
    </>
  );
}
