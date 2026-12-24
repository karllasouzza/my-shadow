import { CatScene } from "@/components/cat/cat-scene";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  startConversation,
  startVoiceConversation,
} from "@/features/chat/navigation";
import { greetingForHour } from "@/features/today/greeting";
import { getAvailableModels } from "@/shared/ai/model-loader";
import { Link, router, useFocusEffect } from "expo-router";
import {
  AudioLines,
  MessageCircle,
  SlidersHorizontal,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

/** How often the app opens with the cat in the tall grass. */
const GRASS_CHANCE = 1 / 3;

export function TodayScreen() {
  const [greeting, setGreeting] = useState(() =>
    greetingForHour(new Date().getHours()),
  );
  const [startsInGrass] = useState(() => Math.random() < GRASS_CHANCE);
  const [needsModel, setNeedsModel] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setGreeting(greetingForHour(new Date().getHours()));
      getAvailableModels().then((result) => {
        if (active) setNeedsModel(result.success && result.data.length === 0);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <ScrollView className="flex-1 bg-background">
      <CatScene
        pose="sitting"
        startsInGrass={startsInGrass}
        title={greeting}
        message="Ainda não leio seus avisos. Por enquanto, a gente conversa."
        action={
          <Link href="/controle" asChild>
            <Button
              variant="ghost"
              size="icon"
              accessibilityLabel="O que a Sombra sabe"
            >
              <Icon
                as={SlidersHorizontal}
                className="size-6 text-wall-foreground"
              />
            </Button>
          </Link>
        }
      />

      <View className="-mt-6 gap-6 rounded-t-3xl bg-background px-5 pb-6 pt-6">
        {needsModel ? (
          <View className="gap-3 rounded-3xl bg-accent p-5">
            <Text variant="h4">Preciso de um modelo de IA</Text>
            <Text className="leading-6">
              Ele é baixado uma vez e depois funciona sem internet, dentro do
              seu celular.
            </Text>
            <Button onPress={() => router.push("/models")}>
              <Text>Escolher modelo</Text>
            </Button>
          </View>
        ) : (
          <View className="gap-3">
            <Pressable
              onPress={startConversation}
              accessibilityRole="button"
              className="min-h-16 flex-row items-center justify-between rounded-3xl border border-border bg-card px-5 active:bg-muted"
            >
              <Text className="text-muted-foreground">
                No que você está pensando?
              </Text>
              <Icon as={MessageCircle} className="size-5 text-foreground" />
            </Pressable>
            <Button size="lg" onPress={() => startVoiceConversation()}>
              <Icon
                as={AudioLines}
                className="size-5 text-primary-foreground"
              />
              <Text>Conversar por voz</Text>
            </Button>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
