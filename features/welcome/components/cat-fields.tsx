import { Text } from "@/components/ui/text";
import type { VoiceId } from "@/features/voice/model/sample-player";
import { cn } from "@/lib/utils";
import {
  DEFAULT_CAT_NAME,
  LOOK_IDS,
  LOOKS,
  MAX_CAT_NAME_LENGTH,
  type CatLook,
  type CatSex,
} from "@/shared/profile";
import { CatCanvas } from "@/components/cat/cat-canvas";
import { FACE } from "@/components/cat/cat-framing";
import { CAT_IMAGE_CACHE, CAT_IMAGES } from "@/components/cat/cat-images";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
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

const LOOK_SIZE = 72;
const LOOK_BORDER = 2;

interface Corner {
  x: number;
  y: number;
}

/** The place of each cat, or none until all are known. */
function toTiles(corners: Partial<Record<CatLook, Corner>>) {
  const tiles = LOOK_IDS.flatMap((look) => {
    const corner = corners[look];
    if (!corner) return [];
    const { x, y } = corner;
    return {
      look,
      x: x + LOOK_BORDER,
      y: y + LOOK_BORDER,
      size: LOOK_SIZE - 2 * LOOK_BORDER,
    };
  });
  return tiles.length === LOOK_IDS.length ? tiles : null;
}

interface LookChoiceProps {
  sex: CatSex;
  value: CatLook;
  onChange: (value: CatLook) => void;
}

/** Every look in motion: one drawing over all the buttons, as each one is slow to open. */
function LookChoice({ sex, value, onChange }: LookChoiceProps) {
  const [corners, setCorners] = useState<Partial<Record<CatLook, Corner>>>({});
  const [isStill, setIsStill] = useState(false);
  const tiles = toTiles(corners);

  const measure = (look: CatLook, { nativeEvent }: LayoutChangeEvent) => {
    const { x, y, width } = nativeEvent.layout;
    const corner = { x: x + (width - LOOK_SIZE) / 2, y };
    setCorners((known) => ({ ...known, [look]: corner }));
  };

  return (
    <View className="gap-2">
      <Text className="font-semibold">Minha aparência</Text>
      <View
        className="flex-row flex-wrap gap-y-3"
        accessibilityRole="radiogroup"
        accessibilityLabel="Minha aparência"
      >
        {LOOK_IDS.map((look) => (
          <Pressable
            key={look}
            onLayout={(event) => measure(look, event)}
            onPress={() => onChange(look)}
            accessibilityRole="radio"
            accessibilityLabel={LOOKS[look][sex]}
            accessibilityState={{ checked: look === value }}
            className="w-1/4 items-center gap-1 active:opacity-70"
          >
            <View
              style={{
                width: LOOK_SIZE,
                height: LOOK_SIZE,
                borderWidth: LOOK_BORDER,
              }}
              className={cn(
                "overflow-hidden rounded-2xl bg-wall",
                look === value ? "border-foreground" : "border-transparent",
              )}
            >
              {isStill && (
                <Image
                  {...CAT_IMAGE_CACHE}
                  source={CAT_IMAGES[look]["portrait-calm"]}
                  // A little larger, to leave the tip of the tail out
                  style={{ position: "absolute", inset: -6 }}
                  contentFit="cover"
                />
              )}
            </View>
            <Text
              className={cn(
                "text-sm capitalize",
                look === value && "font-semibold",
              )}
            >
              {LOOKS[look][sex]}
            </Text>
          </Pressable>
        ))}
        {tiles && !isStill && (
          <CatCanvas
            state="presente"
            camera={FACE}
            tiles={tiles}
            onUnavailable={() => setIsStill(true)}
          />
        )}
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
      <LookChoice
        sex={value.sex ?? "male"}
        value={value.look}
        onChange={(look) => change({ look })}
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
