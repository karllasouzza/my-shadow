import { Image } from "expo-image";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

/**
 * A recorded loop instead of the 3D cat: while it shows, the phone is busy
 * thinking and drawing in 3D would make the answer take longer.
 */
export function StreamingIndicator() {
  const isMotionReduced = useReducedMotion();

  return (
    <View className="py-1">
      <Image
        source={
          isMotionReduced
            ? require("@/assets/images/cat/thinking.webp")
            : require("@/assets/images/cat/thinking-loop.webp")
        }
        style={{ height: 104, aspectRatio: 326 / 298 }}
        contentFit="contain"
        accessible
        accessibilityRole="image"
        accessibilityLabel="Pensando"
      />
    </View>
  );
}
