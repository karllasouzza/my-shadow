import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { CatCanvas } from "./cat-canvas";
import { FULL_BODY, FULL_BODY_FRAME } from "./cat-framing";
import type { CatState } from "./cat-stage";

interface Pose {
  source: number;
  state: CatState;
  /** Where the image was cut from in the full picture. */
  crop: { x: number; y: number; width: number; height: number };
}

const POSES = {
  sitting: {
    source: require("@/assets/images/cat/sitting.webp"),
    state: "presente",
    crop: { x: 411, y: 205, width: 745, height: 868 },
  },
  listening: {
    source: require("@/assets/images/cat/listening.webp"),
    state: "ouvindo",
    crop: { x: 378, y: 185, width: 858, height: 897 },
  },
  thinking: {
    source: require("@/assets/images/cat/thinking.webp"),
    state: "pensando",
    crop: { x: 469, y: 243, width: 647, height: 869 },
  },
  searching: {
    source: require("@/assets/images/cat/searching.webp"),
    state: "pesquisando",
    crop: { x: 214, y: 518, width: 869, height: 598 },
  },
  sleeping: {
    source: require("@/assets/images/cat/sleeping.webp"),
    state: "dormindo",
    crop: { x: 241, y: 420, width: 1066, height: 673 },
  },
  mirror: {
    source: require("@/assets/images/cat/mirror.webp"),
    state: "espelho",
    crop: { x: 253, y: 83, width: 951, height: 959 },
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
export function CatFigure({ pose, height, label, animated }: CatFigureProps) {
  const [isMoving, setIsMoving] = useState(false);
  const { source, state, crop } = POSES[pose];
  const scale = height / crop.height;

  return (
    <View
      style={{ height, width: crop.width * scale }}
      accessible={!!label}
      accessibilityRole={label ? "image" : undefined}
      accessibilityLabel={label}
    >
      <Image
        source={source}
        style={{ width: "100%", height: "100%", opacity: isMoving ? 0 : 1 }}
        contentFit="contain"
      />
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
          />
        </View>
      )}
    </View>
  );
}
