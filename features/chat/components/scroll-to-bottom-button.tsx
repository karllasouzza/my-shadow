import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import React, { useEffect, useRef } from "react";
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

interface ScrollToBottomButtonProps {
  visible: boolean;
  onPress: () => void;
}

const ANIM_DURATION = 250;

export function ScrollToBottomButton({
  visible,
  onPress,
}: ScrollToBottomButtonProps) {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(0);
  const prevVisible = useRef(visible);

  useEffect(() => {
    if (prevVisible.current === visible) return;
    prevVisible.current = visible;

    if (visible) {
      translateY.value = withTiming(0, {
        duration: ANIM_DURATION,
        easing: Easing.out(Easing.cubic),
      });
      opacity.value = withTiming(1, {
        duration: ANIM_DURATION,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      translateY.value = withTiming(10, {
        duration: ANIM_DURATION * 0.7,
        easing: Easing.in(Easing.cubic),
      });
      opacity.value = withTiming(0, {
        duration: ANIM_DURATION * 0.7,
        easing: Easing.in(Easing.cubic),
      });
    }
  }, [visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      // On the right, clear of the cat. Animated.View ignores className here.
      style={[{ position: "absolute", bottom: 12, right: 16 }, animatedStyle]}
      pointerEvents={visible ? "auto" : "none"}
    >
      <Button
        variant="secondary"
        size="icon"
        onPress={onPress}
        className="rounded-full shadow-lg pointer-events-auto"
        accessibilityLabel="Rolar para baixo"
      >
        <Icon
          as={require("lucide-react-native").ChevronDown}
          className="size-5 text-foreground"
        />
      </Button>
    </Animated.View>
  );
}
