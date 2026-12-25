import { getCat, type CatLook } from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { CatCanvas } from "./cat-canvas";
import { FULL_BODY, FULL_BODY_FRAME } from "./cat-framing";
import { CAT_IMAGE_CACHE, CAT_IMAGES, type CatImage } from "./cat-images";
import type { CatState } from "./cat-stage";

interface Pose {
  state: CatState;
  /** For phones that cannot draw the 3D, or where less motion was asked for. */
  image: CatImage;
  /** Where the image was cut from in the full picture. */
  crop: { x: number; y: number; width: number; height: number };
}

/** The cat wakes up in the same place where it naps. */
const BED = { x: 220, y: 171, width: 992, height: 927 };

const POSES = {
  sitting: {
    image: "sitting",
    state: "presente",
    crop: { x: 411, y: 206, width: 828, height: 867 },
  },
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
  },
  napping: { image: "napping", state: "dormindo", crop: BED },
  waking: { image: "waking", state: "acorda", crop: BED },
  celebrating: {
    image: "celebrating",
    state: "pronto",
    crop: { x: 376, y: 179, width: 792, height: 902 },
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
  /** Keeps the place of the cat, without the cat. */
  isAway?: boolean;
}

/**
 * The whole cat in 3D. Only for parts of a screen: windows such as dialogs are
 * outside the navigation it depends on.
 */
export function CatFigure({
  pose,
  height,
  label,
  look: triedLook,
  isAway = false,
}: CatFigureProps) {
  const { look: chosenLook } = useValue(getCat);
  const look = triedLook ?? chosenLook;
  const [isStill, setIsStill] = useState(false);
  const { state, crop, image }: Pose = POSES[pose];
  const scale = height / crop.height;

  return (
    <View
      style={{ height, width: crop.width * scale }}
      accessible={!!label}
      accessibilityRole={label ? "image" : undefined}
      accessibilityLabel={label}
    >
      {!isAway && isStill && (
        <Image
          {...CAT_IMAGE_CACHE}
          source={CAT_IMAGES[look][image]}
          style={{ width: "100%", height: "100%" }}
          contentFit="contain"
        />
      )}
      {!isAway && !isStill && (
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
            onUnavailable={() => setIsStill(true)}
          />
        </View>
      )}
    </View>
  );
}
