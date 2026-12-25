import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { getProfile, saveProfile, type Profile } from "@/shared/profile";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useVoiceCallBarHeight } from "@/features/voice/view/voice-call-host";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  GoalsField,
  NameField,
  OccupationField,
  TreatmentField,
} from "../components/answer-fields";
import type { AnswerId } from "../model/labels";

const ANSWERS = {
  nome: { title: "Como eu te chamo?", key: "name", Field: NameField },
  tratamento: {
    title: "Como eu falo com você?",
    key: "treatment",
    Field: TreatmentField,
  },
  ocupacao: {
    title: "O que você faz?",
    key: "occupation",
    Field: OccupationField,
  },
  objetivos: {
    title: "O que você quer mais?",
    key: "goals",
    Field: GoalsField,
  },
} as const satisfies Record<
  AnswerId,
  { title: string; key: keyof Profile; Field: typeof NameField }
>;

export function EditAnswerScreen({ id }: { id: AnswerId }) {
  const insets = useSafeAreaInsets();
  const callBarHeight = useVoiceCallBarHeight();
  const { title, key, Field } = ANSWERS[id];
  const [draft, setDraft] = useState<Profile>(getProfile);

  const save = (answer: Profile) => {
    saveProfile(answer);
    router.back();
  };

  return (
    <View className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={callBarHeight}
        style={{ flex: 1 }}
      >
        <TopBar title={title} showBack onBack={() => router.back()} />
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            padding: 20,
            paddingBottom: insets.bottom + 16,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Field
            value={draft}
            onChange={(changes) => setDraft({ ...draft, ...changes })}
          />
          <View className="mt-auto gap-1 pt-6">
            <Button size="lg" onPress={() => save({ [key]: draft[key] })}>
              <Text>Salvar</Text>
            </Button>
            {getProfile()[key] !== undefined && (
              <Button
                variant="ghost"
                onPress={() => save({ [key]: undefined })}
              >
                <Text>Apagar esta resposta</Text>
              </Button>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export const isAnswerId = (id: string | undefined): id is AnswerId =>
  id !== undefined && id in ANSWERS;
