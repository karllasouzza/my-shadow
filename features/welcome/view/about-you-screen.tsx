import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { ForgetDialog } from "@/features/memory/components/forget-dialog";
import {
  canSaveProfile,
  clearProfile,
  getProfile,
  isProfileEmpty,
} from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { listAnswers } from "../model/labels";

export function AboutYouScreen() {
  const profile = useValue(getProfile);
  const [isErasing, setIsErasing] = useState(false);

  return (
    <View className="flex-1 bg-background">
      <TopBar title="Sobre você" showBack onBack={() => router.back()} />
      {canSaveProfile ? (
        <ScrollView contentContainerClassName="gap-5 px-5 pb-8">
          <View>
            {listAnswers(profile).map(({ id, title, value }) => (
              <Pressable
                key={id}
                onPress={() => router.push(`/sobre-voce/${id}`)}
                accessibilityRole="button"
                className="min-h-16 flex-row items-center gap-3 border-b border-border py-4 active:opacity-70"
              >
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm text-muted-foreground">{title}</Text>
                  <Text className="font-semibold">{value}</Text>
                </View>
                <Icon
                  as={ChevronRight}
                  className="size-5 text-muted-foreground"
                />
              </Pressable>
            ))}
          </View>
          <View className="gap-1 rounded-3xl bg-accent p-5">
            <Text className="font-semibold">Quem lê isto</Text>
            <Text className="leading-6">
              Só o modelo que roda neste celular. Se a busca na web estiver
              ligada, sai apenas o texto da busca.
            </Text>
          </View>
          {!isProfileEmpty(profile) && (
            <>
              <Button
                variant="outline"
                className="border-destructive"
                onPress={() => setIsErasing(true)}
              >
                <Text className="text-destructive">Apagar o que contei</Text>
              </Button>
              <Text className="text-sm text-muted-foreground">
                Apagar não mexe nas conversas nem nas lembranças.
              </Text>
            </>
          )}
        </ScrollView>
      ) : (
        <Text className="px-5 py-8 text-center leading-6 text-muted-foreground">
          O arquivo criptografado com as suas respostas não abriu, então não vou
          usar nem guardar nada agora. Feche e abra o app para tentar de novo.
        </Text>
      )}
      <ForgetDialog
        open={isErasing}
        title="Apagar o que você contou?"
        description="Eu paro de usar seu nome e as outras respostas. Não dá para desfazer."
        confirmLabel="Apagar"
        onConfirm={clearProfile}
        onClose={() => setIsErasing(false)}
      />
    </View>
  );
}
