import { Text } from "@/components/ui/text";
import { useUserPreferences } from "@/context/user-preferences/context";
import { rawColors } from "@/lib/themes";
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Polygon } from "react-native-svg";
import { CatCanvas } from "./cat-canvas";
import { CatFigure, type CatPose } from "./cat-figure";
import { TALL_GRASS } from "./cat-framing";

const SCENE_HEIGHT = 300;
const CAT_HEIGHT = 205;
/** Wider than most phones: the left side, which is only ground, gets cut. */
const GRASS_WIDTH = 480;
/** The heaviest scene of the cat. Turn it off here if phones cannot take it. */
const HAS_TALL_GRASS = true;

// Four window panes, slanted like light falling on the wall.
const PANES = [
  "72,0 158,0 128,88 42,88",
  "168,0 254,0 224,88 138,88",
  "39,98 125,98 95,186 9,186",
  "135,98 221,98 191,186 105,186",
];

interface CatSceneProps {
  pose: CatPose;
  title: string;
  message: string;
  /** Rendered in the top right corner. */
  action?: ReactNode;
  /**
   * When given, a tap takes the cat for a walk in the tall grass and back, and
   * this tells where it starts.
   */
  startsInGrass?: boolean;
}

/** The lilac wall with window light where the cat lives. */
export function CatScene({
  pose,
  title,
  message,
  action,
  startsInGrass,
}: CatSceneProps) {
  const canWalk = HAS_TALL_GRASS && startsInGrass !== undefined;
  const [wantsGrass, setWantsGrass] = useState(canWalk && startsInGrass);
  const [isGrassVisible, setIsGrassVisible] = useState(false);
  const [hasGrass, setHasGrass] = useState(canWalk);
  const giveUpGrass = useCallback(() => {
    setHasGrass(false);
    setWantsGrass(false);
  }, []);

  const insets = useSafeAreaInsets();
  const { theme, colorScheme } = useUserPreferences();
  const scheme = colorScheme === "dark" ? "dark" : "light";
  const beam = `hsl(${rawColors[theme][scheme]["--color-beam"].replaceAll(" ", ", ")})`;

  return (
    <View
      className="overflow-hidden bg-wall"
      style={{ height: SCENE_HEIGHT + insets.top }}
    >
      <View className="absolute inset-x-0 bottom-0 h-14 bg-floor" />
      <View
        className="absolute right-2"
        style={{ top: insets.top + 24, opacity: isGrassVisible ? 0 : 1 }}
      >
        <Svg width={254} height={186}>
          {PANES.map((points) => (
            <Polygon key={points} points={points} fill={beam} />
          ))}
        </Svg>
      </View>

      {wantsGrass && (
        <View
          className="absolute bottom-0 right-0"
          style={{
            width: GRASS_WIDTH,
            height: SCENE_HEIGHT,
            pointerEvents: "none",
          }}
        >
          <CatCanvas
            state="natureza"
            camera={TALL_GRASS}
            onVisibleChange={setIsGrassVisible}
            onUnavailable={giveUpGrass}
          />
        </View>
      )}

      {/* The cat stays inside until the grass is ready to be drawn. */}
      <Pressable
        className="absolute bottom-7 right-2"
        style={{ opacity: isGrassVisible ? 0 : 1 }}
        disabled={!hasGrass}
        onPress={() => setWantsGrass(!wantsGrass)}
        accessible={hasGrass}
        accessibilityRole="button"
        accessibilityLabel={
          wantsGrass ? "Trazer o gato para casa" : "Levar o gato para passear"
        }
      >
        <CatFigure pose={pose} height={CAT_HEIGHT} animated={!wantsGrass} />
      </Pressable>

      <View
        className="absolute left-5 w-[40%] gap-2"
        style={{ top: insets.top + 56 }}
      >
        <Text variant="h1" className="text-left text-wall-foreground">
          {title}
        </Text>
        <Text className="leading-6 text-wall-foreground">{message}</Text>
      </View>

      {action && (
        <View className="absolute right-3" style={{ top: insets.top + 8 }}>
          {action}
        </View>
      )}
    </View>
  );
}
