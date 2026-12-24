import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { CatCanvas } from "./cat-canvas";
import {
  CURLED_UP,
  HAS_TALL_GRASS,
  PORTRAIT,
  TALL_GRASS_CENTERED,
  WITH_BOX,
  WITH_YARN,
  type CatCamera,
} from "./cat-framing";
import type { CatState } from "./cat-stage";

const MOODS = {
  calm: {
    source: require("@/assets/images/cat/portrait-calm.webp"),
    state: "presente",
    camera: PORTRAIT,
  },
  listening: {
    source: require("@/assets/images/cat/portrait-listening.webp"),
    state: "escutando",
    camera: PORTRAIT,
  },
  thinking: {
    source: require("@/assets/images/cat/portrait-thinking.webp"),
    state: "refletindo",
    camera: PORTRAIT,
  },
  speaking: {
    source: require("@/assets/images/cat/portrait-speaking.webp"),
    state: "falando",
    camera: PORTRAIT,
  },
  playing: {
    source: require("@/assets/images/cat/portrait-playing.webp"),
    state: "pensando",
    camera: WITH_YARN,
  },
  searching: {
    source: require("@/assets/images/cat/portrait-searching.webp"),
    state: "pesquisando",
    camera: WITH_BOX,
  },
  /** Resting: a walk in the tall grass, or a nap where that is turned off. */
  resting: {
    source: require("@/assets/images/cat/portrait-asleep.webp"),
    state: HAS_TALL_GRASS ? "natureza" : "enrolado",
    camera: HAS_TALL_GRASS ? TALL_GRASS_CENTERED : CURLED_UP,
  },
} satisfies Record<
  string,
  { source: number; state: CatState; camera: CatCamera }
>;

export type CatMood = keyof typeof MOODS;

interface CatPortraitProps {
  mood: CatMood;
  height: number;
  /** False keeps the still image, for when the phone is too busy. */
  animated?: boolean;
}

/**
 * The cat up close, as wide as its parent, for conversations: the face shows
 * who is speaking. It is cut at the bottom, so something must stand in front.
 */
export function CatPortrait({
  mood,
  height,
  animated = true,
}: CatPortraitProps) {
  const [isMoving, setIsMoving] = useState(false);
  const { source, state, camera } = MOODS[mood];

  return (
    <View style={{ width: "100%", height }}>
      <Image
        source={source}
        style={{ width: "100%", height: "100%", opacity: isMoving ? 0 : 1 }}
        contentFit="cover"
      />
      {animated && (
        <CatCanvas
          state={state}
          camera={camera}
          onVisibleChange={setIsMoving}
        />
      )}
    </View>
  );
}
