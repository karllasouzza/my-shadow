import { Text } from "@/components/ui/text";
import { getCat } from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CatCanvas } from "./cat-canvas";
import { CatFigure, type CatPose } from "./cat-figure";
import { HAS_TALL_GRASS, TALL_GRASS } from "./cat-framing";
import { WindowLight } from "./window-light";

const SCENE_HEIGHT = 300;
const CAT_HEIGHT = 205;
/** Wider than most phones: the left side, which is only ground, gets cut. */
const GRASS_WIDTH = 480;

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
  const cat = useValue(getCat);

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
        <WindowLight />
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
            look={cat.look}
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
          wantsGrass
            ? `Trazer ${cat.the} para casa`
            : `Levar ${cat.the} para passear`
        }
      >
        <CatFigure
          pose={pose}
          height={CAT_HEIGHT}
          animated={!isGrassVisible && !(wantsGrass && startsInGrass)}
        />
      </Pressable>

      <View
        className="absolute left-5 w-[40%] gap-2"
        style={{ top: insets.top + 56 }}
      >
        <Text variant="h1" className="text-left text-wall-foreground">
          {title}
        </Text>
        {/* Ends short of the column, where the tall grass begins. */}
        <Text className="pr-3 leading-6 text-wall-foreground">{message}</Text>
      </View>

      {action && (
        <View className="absolute right-3" style={{ top: insets.top + 8 }}>
          {action}
        </View>
      )}
    </View>
  );
}
