import { CatScene } from "@/components/cat/cat-scene";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { startVoiceConversation } from "@/features/chat/navigation";
import { MemorySuggestions } from "@/features/memory/components/memory-suggestions";
import { getMemoryStatus, listSuggestions } from "@/shared/memory";
import { useValue } from "@legendapp/state/react";
import { ScrollView, View } from "react-native";

export function MirrorScreen() {
  const suggestions = useValue(() =>
    getMemoryStatus() === "on" ? listSuggestions() : [],
  );
  const count = suggestions.length;

  return (
    <ScrollView className="flex-1 bg-background">
      <CatScene
        pose="mirror"
        title="Espelho"
        message={
          count === 0
            ? "O que você faz sem notar."
            : count === 1
              ? "Separei uma frase sua."
              : `Separei ${count} frases suas.`
        }
      />

      <View className="-mt-6 gap-4 rounded-t-3xl bg-background px-5 pb-6 pt-6">
        {count > 0 && <MemorySuggestions suggestions={suggestions} />}
        <Text variant="h3" className={count > 0 ? "mt-4" : undefined}>
          {count > 0 ? "Seus hábitos" : "Ainda não tenho o que mostrar"}
        </Text>
        <Text className="leading-6">
          Esta parte está sendo construída. Quando você me deixar ver o uso dos
          apps, aqui aparece o que se repete: o que tomou seu tempo, o que você
          queria fazer mais e o que ficou esquecido.
        </Text>
        <Text className="leading-6 text-muted-foreground">
          Quem decide o que faz bem é você. Eu só mostro.
        </Text>
        <Button className="mt-2" onPress={() => startVoiceConversation()}>
          <Text>Pensar em voz alta comigo</Text>
        </Button>
      </View>
    </ScrollView>
  );
}
