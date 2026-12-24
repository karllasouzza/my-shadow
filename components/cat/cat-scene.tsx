import { Text } from "@/components/ui/text";
import { useUserPreferences } from "@/context/user-preferences/context";
import { rawColors } from "@/lib/themes";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Polygon } from "react-native-svg";
import { CatFigure, type CatPose } from "./cat-figure";

const SCENE_HEIGHT = 300;
const CAT_HEIGHT = 205;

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
}

/** The lilac wall with window light where the cat lives. */
export function CatScene({ pose, title, message, action }: CatSceneProps) {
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
      <View className="absolute right-2" style={{ top: insets.top + 24 }}>
        <Svg width={254} height={186}>
          {PANES.map((points) => (
            <Polygon key={points} points={points} fill={beam} />
          ))}
        </Svg>
      </View>

      <View className="absolute bottom-7 right-6">
        <CatFigure pose={pose} height={CAT_HEIGHT} animated />
      </View>

      <View
        className="absolute left-5 w-[46%] gap-2"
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
