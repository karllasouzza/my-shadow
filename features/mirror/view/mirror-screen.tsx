import { CatScene } from "@/components/cat/cat-scene";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { startConversation } from "@/features/chat/navigation";
import { ScrollView, View } from "react-native";

export function MirrorScreen() {
  return (
    <ScrollView className="flex-1 bg-background">
      <CatScene
        pose="mirror"
        title="Espelho"
        message="O que você faz sem notar."
      />

      <View className="-mt-6 gap-4 rounded-t-3xl bg-background px-5 pb-6 pt-6">
        <Text variant="h3">Ainda não tenho o que mostrar</Text>
        <Text className="leading-6">
          Esta parte está sendo construída. Quando você me deixar ver o uso dos
          apps, aqui aparece o que se repete: o que tomou seu tempo, o que você
          queria fazer mais e o que ficou esquecido.
        </Text>
        <Text className="leading-6 text-muted-foreground">
          Quem decide o que faz bem é você. Eu só mostro.
        </Text>
        <Button className="mt-2" onPress={startConversation}>
          <Text>Pensar em voz alta comigo</Text>
        </Button>
      </View>
    </ScrollView>
  );
}
