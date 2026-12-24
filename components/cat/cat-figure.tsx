import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { CatCanvas } from "./cat-canvas";
import { FULL_BODY, FULL_BODY_FRAME } from "./cat-framing";
import type { CatState } from "./cat-stage";

interface Still {
  source: number;
  /** Where the image was cut from in the full picture. */
  crop: { x: number; y: number; width: number; height: number };
}

interface Pose extends Still {
  state: CatState;
  /**
   * Shown while the 3D opens, when the animation does not begin like the still
   * image. Null for a scene that begins without the cat.
   */
  opening?: Still | null;
}

const SITTING: Still = {
  source: require("@/assets/images/cat/sitting.webp"),
  crop: { x: 411, y: 206, width: 828, height: 867 },
};

/** The same cut as `waking`, so the cat wakes up in the same place. */
const NAPPING: Still = {
  source: require("@/assets/images/cat/napping.webp"),
  crop: { x: 220, y: 171, width: 992, height: 927 },
};

const POSES = {
  sitting: { ...SITTING, state: "presente" },
  listening: {
    source: require("@/assets/images/cat/listening.webp"),
    state: "ouvindo",
    crop: { x: 378, y: 187, width: 782, height: 895 },
  },
  thinking: {
    source: require("@/assets/images/cat/thinking.webp"),
    state: "pensando",
    crop: { x: 470, y: 245, width: 692, height: 867 },
  },
  searching: {
    source: require("@/assets/images/cat/searching.webp"),
    state: "pesquisando",
    crop: { x: 206, y: 519, width: 884, height: 604 },
  },
  sleeping: {
    source: require("@/assets/images/cat/sleeping.webp"),
    state: "dormindo",
    crop: { x: 220, y: 267, width: 875, height: 831 },
  },
  mirror: {
    source: require("@/assets/images/cat/mirror.webp"),
    state: "espelho",
    crop: { x: 202, y: 90, width: 976, height: 952 },
  },
  arriving: {
    source: require("@/assets/images/cat/arriving.webp"),
    state: "chegada",
    crop: { x: 333, y: 198, width: 931, height: 881 },
    opening: null,
  },
  cuddling: {
    source: require("@/assets/images/cat/cuddling.webp"),
    state: "cabecada",
    crop: { x: 383, y: 180, width: 823, height: 910 },
  },
  collar: {
    source: require("@/assets/images/cat/collar.webp"),
    state: "coleira",
    crop: { x: 411, y: 217, width: 806, height: 853 },
    opening: SITTING,
  },
  napping: { ...NAPPING, state: "dormindo" },
  waking: {
    source: require("@/assets/images/cat/waking.webp"),
    state: "acorda",
    crop: NAPPING.crop,
    opening: NAPPING,
  },
  celebrating: {
    source: require("@/assets/images/cat/celebrating.webp"),
    state: "pronto",
    crop: { x: 376, y: 179, width: 792, height: 902 },
    opening: SITTING,
  },
} satisfies Record<string, Pose>;

export type CatPose = keyof typeof POSES;

interface CatFigureProps {
  pose: CatPose;
  height: number;
  /** Omit when the cat only decorates text that already says the same. */
  label?: string;
  /**
   * Plays the 3D animation over the still image. Only for parts of a screen:
   * windows such as dialogs are outside the navigation it depends on.
   */
  animated?: boolean;
}

/** The whole cat. The still image stays wherever the 3D cannot be drawn. */
export function CatFigure({
  pose,
  height,
  label,
  animated = false,
}: CatFigureProps) {
  const [isMoving, setIsMoving] = useState(false);
  const [isStill, setIsStill] = useState(!animated);
  const { state, crop, opening, ...still }: Pose = POSES[pose];
  const scale = height / crop.height;
  const shown = isStill || opening === undefined ? { ...still, crop } : opening;

  return (
    <View
      style={{ height, width: crop.width * scale }}
      accessible={!!label}
      accessibilityRole={label ? "image" : undefined}
      accessibilityLabel={label}
    >
      {shown && (
        <Image
          source={shown.source}
          style={{
            position: "absolute",
            left: (shown.crop.x - crop.x) * scale,
            top: (shown.crop.y - crop.y) * scale,
            width: shown.crop.width * scale,
            height: shown.crop.height * scale,
            opacity: isMoving ? 0 : 1,
          }}
          contentFit="contain"
        />
      )}
      {animated && (
        <View
          style={{
            position: "absolute",
            left: -crop.x * scale,
            top: -crop.y * scale,
            width: FULL_BODY_FRAME.width * scale,
            height: FULL_BODY_FRAME.height * scale,
            pointerEvents: "none",
          }}
        >
          <CatCanvas
            state={state}
            camera={FULL_BODY}
            onVisibleChange={setIsMoving}
            onUnavailable={() => setIsStill(true)}
          />
        </View>
      )}
    </View>
  );
}
