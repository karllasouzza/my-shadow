import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import {
  GOALS,
  MAX_GOALS,
  MAX_NAME_LENGTH,
  MAX_OCCUPATION_LENGTH,
  type Profile,
} from "@/shared/profile";
import type { ComponentProps } from "react";
import { Pressable, View } from "react-native";
import { goalLabel, TREATMENTS } from "../model/labels";

interface FieldProps {
  value: Profile;
  onChange: (changes: Profile) => void;
}

export function TextField({
  label,
  ...props
}: ComponentProps<typeof Input> & { label: string }) {
  return (
    <View className="gap-2">
      <Text className="font-semibold">{label}</Text>
      <Input
        accessibilityLabel={label}
        // The keyboard must not learn or suggest personal answers
        autoCorrect={false}
        importantForAutofill="no"
        className="h-14 rounded-2xl border-foreground bg-card px-4 sm:h-14"
        {...props}
      />
    </View>
  );
}

export function NameField({ value, onChange }: FieldProps) {
  return (
    <TextField
      label="Seu nome ou apelido"
      value={value.name ?? ""}
      onChangeText={(name) => onChange({ name })}
      maxLength={MAX_NAME_LENGTH}
      autoCapitalize="words"
    />
  );
}

export function TreatmentField({ value, onChange }: FieldProps) {
  return (
    <View className="gap-3">
      <Text className="text-muted-foreground">Eu não adivinho pelo nome.</Text>
      <View
        className="gap-3"
        accessibilityRole="radiogroup"
        accessibilityLabel="Como eu falo com você"
      >
        {TREATMENTS.map(({ id, title, example }) => {
          const isChosen = value.treatment === id;
          return (
            <Pressable
              key={id}
              onPress={() => onChange({ treatment: id })}
              accessibilityRole="radio"
              accessibilityState={{ checked: isChosen }}
              className={cn(
                "min-h-16 justify-center gap-0.5 rounded-2xl border-2 px-4 py-3 active:opacity-70",
                isChosen
                  ? "border-foreground bg-accent"
                  : "border-border bg-card",
              )}
            >
              <Text className="font-semibold">{title}</Text>
              <Text className="text-sm text-muted-foreground">{example}</Text>
            </Pressable>
          );
        })}
      </View>
      {value.treatment === "neutral" && (
        <Text className="text-sm text-muted-foreground">
          Ainda pode escapar uma palavra no masculino ou no feminino.
        </Text>
      )}
    </View>
  );
}

export function OccupationField({ value, onChange }: FieldProps) {
  return (
    <TextField
      label="O que você faz"
      placeholder="Trabalho, estudo, rotina"
      value={value.occupation ?? ""}
      onChangeText={(occupation) => onChange({ occupation })}
      maxLength={MAX_OCCUPATION_LENGTH}
    />
  );
}

export function GoalsField({ value, onChange }: FieldProps) {
  const goals = value.goals ?? [];
  const isFull = goals.length >= MAX_GOALS;

  return (
    <View className="gap-2">
      <Text className="font-semibold">O que você quer mais na sua vida</Text>
      <Text className="text-sm text-muted-foreground">Escolha até três.</Text>
      <View className="flex-row flex-wrap gap-2">
        {GOALS.map((goal) => {
          const isChosen = goals.includes(goal);
          const isDisabled = isFull && !isChosen;
          return (
            <Pressable
              key={goal}
              onPress={() =>
                onChange({
                  goals: isChosen
                    ? goals.filter((item) => item !== goal)
                    : [...goals, goal],
                })
              }
              disabled={isDisabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isChosen, disabled: isDisabled }}
              className={cn(
                "min-h-11 justify-center rounded-full border px-4 active:opacity-70",
                isChosen
                  ? "border-foreground bg-accent"
                  : "border-border bg-card",
                isDisabled && "opacity-50",
              )}
            >
              <Text>{goalLabel(goal)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
