import { CatFigure } from "@/components/cat/cat-figure";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { canSaveProfile, getCat } from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CatFields } from "../components/cat-fields";
import { readCatDraft, saveCatDraft } from "../service/cat-choice";

export function AboutCatScreen() {
  const insets = useSafeAreaInsets();
  const cat = useValue(getCat);
  const [draft, setDraft] = useState(readCatDraft);

  const save = () => {
    saveCatDraft(draft);
    router.back();
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <TopBar
          title={`Sobre ${cat.the}`}
          showBack
          onBack={() => router.back()}
        />
        {canSaveProfile ? (
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              padding: 20,
              paddingBottom: insets.bottom + 16,
            }}
            keyboardShouldPersistTaps="handled"
          >
            <View className="mb-5 items-center overflow-hidden rounded-3xl bg-wall pt-4">
              <CatFigure
                pose="sitting"
                height={170}
                look={draft.look}
                animated
              />
            </View>
            <CatFields value={draft} onChange={setDraft} />
            <View className="mt-auto pt-6">
              <Button size="lg" onPress={save}>
                <Text>Salvar</Text>
              </Button>
            </View>
          </ScrollView>
        ) : (
          <Text className="px-5 py-8 text-center leading-6 text-muted-foreground">
            O arquivo criptografado com as suas escolhas não abriu, então não
            vou guardar nada agora. Feche e abra o app para tentar de novo.
          </Text>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}
