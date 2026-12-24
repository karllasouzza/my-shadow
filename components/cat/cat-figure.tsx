import { Image } from "expo-image";

const POSES = {
  sitting: {
    source: require("@/assets/images/cat/sitting.webp"),
    aspectRatio: 547 / 720,
  },
  listening: {
    source: require("@/assets/images/cat/listening.webp"),
    aspectRatio: 551 / 720,
  },
  thinking: {
    source: require("@/assets/images/cat/thinking.webp"),
    aspectRatio: 581 / 720,
  },
  searching: {
    source: require("@/assets/images/cat/searching.webp"),
    aspectRatio: 720 / 690,
  },
  sleeping: {
    source: require("@/assets/images/cat/sleeping.webp"),
    aspectRatio: 720 / 522,
  },
  mirror: {
    source: require("@/assets/images/cat/mirror.webp"),
    aspectRatio: 623 / 720,
  },
} as const;

export type CatPose = keyof typeof POSES;

interface CatFigureProps {
  pose: CatPose;
  height: number;
  /** Omit when the cat only decorates text that already says the same. */
  label?: string;
}

/**
 * The cat, in one place, so the animated 3D model can replace the still images
 * without touching the screens.
 */
export function CatFigure({ pose, height, label }: CatFigureProps) {
  const { source, aspectRatio } = POSES[pose];

  return (
    <Image
      source={source}
      style={{ height, aspectRatio }}
      contentFit="contain"
      accessible={!!label}
      accessibilityLabel={label}
    />
  );
}
