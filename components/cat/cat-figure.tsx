import { getCat, type CatLook } from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { CatCanvas } from "./cat-canvas";
import { FULL_BODY, FULL_BODY_FRAME } from "./cat-framing";
import { CAT_IMAGE_CACHE, CAT_IMAGES, type CatImage } from "./cat-images";
import type { CatState } from "./cat-stage";

interface Still {
  image: CatImage;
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
  image: "sitting",
  crop: { x: 411, y: 206, width: 828, height: 867 },
};

/** The same cut as `waking`, so the cat wakes up in the same place. */
const NAPPING: Still = {
  image: "napping",
  crop: { x: 220, y: 171, width: 992, height: 927 },
};

const POSES = {
  sitting: { ...SITTING, state: "presente" },
  listening: {
    image: "listening",
    state: "ouvindo",
    crop: { x: 378, y: 187, width: 782, height: 895 },
  },
  thinking: {
    image: "thinking",
    state: "pensando",
    crop: { x: 460, y: 245, width: 716, height: 874 },
  },
  searching: {
    image: "searching",
    state: "pesquisando",
    crop: { x: 206, y: 519, width: 884, height: 604 },
  },
  sleeping: {
    image: "sleeping",
    state: "dormindo",
    crop: { x: 220, y: 267, width: 875, height: 831 },
  },
  mirror: {
    image: "mirror",
    state: "espelho",
    crop: { x: 202, y: 76, width: 1010, height: 966 },
  },
  arriving: {
    image: "arriving",
    state: "chegada",
    crop: { x: 333, y: 198, width: 931, height: 881 },
    opening: null,
  },
  cuddling: {
    image: "cuddling",
    state: "cabecada",
    crop: { x: 383, y: 180, width: 842, height: 910 },
  },
  collar: {
    image: "collar",
    state: "coleira",
    crop: { x: 411, y: 217, width: 806, height: 853 },
    opening: SITTING,
  },
  napping: { ...NAPPING, state: "dormindo" },
  waking: {
    image: "waking",
    state: "acorda",
    crop: NAPPING.crop,
    opening: NAPPING,
  },
  celebrating: {
    image: "celebrating",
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
  /** To try a look on. Without it the cat wears the one that was chosen. */
  look?: CatLook;
  /** False only while another 3D cat opens to take the place of this one. */
  animated?: boolean;
}

/**
 * The whole cat in 3D, with a still image only until it opens or where it cannot
 * be drawn. For parts of a screen: windows such as dialogs are outside the
 * navigation it depends on.
 */
export function CatFigure({
  pose,
  height,
  label,
  look: triedLook,
  animated = true,
}: CatFigureProps) {
  const { look: chosenLook } = useValue(getCat);
  const look = triedLook ?? chosenLook;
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
          {...CAT_IMAGE_CACHE}
          source={CAT_IMAGES[look][shown.image]}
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
            look={look}
            camera={FULL_BODY}
            onVisibleChange={setIsMoving}
            onUnavailable={() => setIsStill(true)}
          />
        </View>
      )}
    </View>
  );
}
