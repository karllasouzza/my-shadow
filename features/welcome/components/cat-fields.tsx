import { Text } from "@/components/ui/text";
import type { VoiceId } from "@/features/voice/model/sample-player";
import { cn } from "@/lib/utils";
import {
  DEFAULT_CAT_NAME,
  MAX_CAT_NAME_LENGTH,
  type CatSex,
} from "@/shared/profile";
import { Pressable, View } from "react-native";
import { changeCatDraft, type CatDraft } from "../model/cat-draft";
import { TextField } from "./answer-fields";

const SEXES: readonly { id: CatSex; title: string }[] = [
  { id: "male", title: "Gato" },
  { id: "female", title: "Gata" },
];
const VOICES: readonly { id: VoiceId; title: string }[] = [
  { id: "feminina", title: "Feminina" },
  { id: "masculina", title: "Masculina" },
];

interface ChoiceProps<T extends string> {
  label: string;
  options: readonly { id: T; title: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceProps<T>) {
  return (
    <View className="gap-2">
      <Text className="font-semibold">{label}</Text>
      <View
        className="flex-row gap-3"
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {options.map(({ id, title }) => (
          <Pressable
            key={id}
            onPress={() => onChange(id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: id === value }}
            className={cn(
              "min-h-14 flex-1 items-center justify-center rounded-2xl border-2 px-4 active:opacity-70",
              id === value
                ? "border-foreground bg-accent"
                : "border-border bg-card",
            )}
          >
            <Text className="font-semibold">{title}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

interface CatFieldsProps {
  value: CatDraft;
  onChange: (draft: CatDraft) => void;
}

/** Everything about the cat that the person chooses. */
export function CatFields({ value, onChange }: CatFieldsProps) {
  const change = (changes: Partial<CatDraft>) =>
    onChange(changeCatDraft(value, changes));

  return (
    <View className="gap-5">
      <TextField
        label="Meu nome"
        value={value.name}
        placeholder={DEFAULT_CAT_NAME}
        onChangeText={(name) => change({ name })}
        maxLength={MAX_CAT_NAME_LENGTH}
        autoCapitalize="words"
      />
      <Choice
        label="Eu sou"
        options={SEXES}
        value={value.sex}
        onChange={(sex) => change({ sex })}
      />
      <Choice
        label="Minha voz"
        options={VOICES}
        value={value.voice}
        onChange={(voice) => change({ voice })}
      />
    </View>
  );
}
