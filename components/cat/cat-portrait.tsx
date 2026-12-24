import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { CatCanvas } from "./cat-canvas";
import { PORTRAIT } from "./cat-framing";
import type { CatState } from "./cat-stage";

const MOODS = {
  calm: {
    source: require("@/assets/images/cat/portrait-calm.webp"),
    state: "atento",
  },
  listening: {
    source: require("@/assets/images/cat/portrait-listening.webp"),
    state: "escutando",
  },
  thinking: {
    source: require("@/assets/images/cat/portrait-thinking.webp"),
    state: "matutando",
  },
  speaking: {
    source: require("@/assets/images/cat/portrait-speaking.webp"),
    state: "falando",
  },
  asleep: {
    source: require("@/assets/images/cat/portrait-asleep.webp"),
    state: "cochilando",
  },
} satisfies Record<string, { source: number; state: CatState }>;

export type CatMood = keyof typeof MOODS;

interface CatPortraitProps {
  mood: CatMood;
  height: number;
}

/**
 * The cat up close, as wide as its parent, for conversations: the face shows
 * who is speaking. It is cut at the bottom, so something must stand in front.
 */
export function CatPortrait({ mood, height }: CatPortraitProps) {
  const [isMoving, setIsMoving] = useState(false);
  const { source, state } = MOODS[mood];

  return (
    <View style={{ width: "100%", height }}>
      <Image
        source={source}
        style={{ width: "100%", height: "100%", opacity: isMoving ? 0 : 1 }}
        contentFit="cover"
      />
      <CatCanvas
        state={state}
        camera={PORTRAIT}
        onVisibleChange={setIsMoving}
      />
    </View>
  );
}
