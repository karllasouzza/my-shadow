import { getCat } from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { CatCanvas, FloatingCatCanvas } from "./cat-canvas";
import {
  CURLED_UP,
  HAS_TALL_GRASS,
  PORTRAIT,
  TALL_GRASS_CENTERED,
  WITH_BOX,
  WITH_YARN,
  type CatCamera,
} from "./cat-framing";
import { CAT_IMAGE_CACHE, CAT_IMAGES, type CatImage } from "./cat-images";
import type { CatState } from "./cat-stage";

const MOODS = {
  calm: {
    image: "portrait-calm",
    state: "presente",
    camera: PORTRAIT,
  },
  listening: {
    image: "portrait-listening",
    state: "escutando",
    camera: PORTRAIT,
  },
  thinking: {
    image: "portrait-thinking",
    state: "refletindo",
    camera: PORTRAIT,
  },
  speaking: {
    image: "portrait-speaking",
    state: "falando",
    camera: PORTRAIT,
  },
  playing: {
    image: "portrait-playing",
    state: "pensando",
    camera: WITH_YARN,
  },
  searching: {
    image: "portrait-searching",
    state: "pesquisando",
    camera: WITH_BOX,
  },
  /** Resting: a walk in the tall grass, or a nap where that is turned off. */
  resting: {
    image: "portrait-asleep",
    state: HAS_TALL_GRASS ? "natureza" : "enrolado",
    camera: HAS_TALL_GRASS ? TALL_GRASS_CENTERED : CURLED_UP,
  },
} satisfies Record<
  string,
  { image: CatImage; state: CatState; camera: CatCamera }
>;

export type CatMood = keyof typeof MOODS;

interface CatPortraitProps {
  mood: CatMood;
  height: number;
  /** Over all the screens, and in none of them. */
  isFloating?: boolean;
}

/**
 * The 3D cat up close, as wide as its parent, for conversations: the face shows
 * who is speaking. The still image is only for phones that cannot draw it, or
 * where the person asked for less motion. It is cut at the bottom, so something must stand in front.
 */
export function CatPortrait({
  mood,
  height,
  isFloating = false,
}: CatPortraitProps) {
  const { look } = useValue(getCat);
  const [isStill, setIsStill] = useState(false);
  const { image, state, camera } = MOODS[mood];
  const Canvas = isFloating ? FloatingCatCanvas : CatCanvas;

  return (
    <View style={{ width: "100%", height }}>
      {isStill ? (
        <Image
          {...CAT_IMAGE_CACHE}
          source={CAT_IMAGES[look][image]}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
        />
      ) : (
        <Canvas
          state={state}
          look={look}
          camera={camera}
          onUnavailable={() => setIsStill(true)}
        />
      )}
    </View>
  );
}
