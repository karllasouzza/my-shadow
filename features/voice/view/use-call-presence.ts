import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const ENTER_MS = 450;
const EXIT_MS = 450;
/** The animation may begin a little after the timer. */
const EXIT_MARGIN_MS = 50;
/** How far below its place the cat begins, as a share of its height. */
const CAT_DROP = 0.6;
const CONTROLS_DROP = 48;

/**
 * The cat comes up as the call opens and goes down as it closes. The screen only
 * changes after that, with nothing left to blink when the 3D is taken away.
 */
export function useCallPresence(catHeight: number) {
  const isMotionReduced = useReducedMotion();
  /** From 0, away, to 1, in place. */
  const presence = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setIsLeaving(false);
      presence.set(
        withTiming(1, { duration: ENTER_MS, easing: Easing.out(Easing.cubic) }),
      );
    }, [presence]),
  );
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const leaveThen = useCallback(
    (go: () => void) => {
      if (timer.current) return;
      // Out of sight, the animation would only hold the change
      if (isMotionReduced || AppState.currentState !== "active") return go();
      setIsLeaving(true);
      presence.set(
        withTiming(0, { duration: EXIT_MS, easing: Easing.inOut(Easing.quad) }),
      );
      timer.current = setTimeout(() => {
        timer.current = null;
        go();
      }, EXIT_MS + EXIT_MARGIN_MS);
    },
    [isMotionReduced, presence],
  );

  const screenStyle = useAnimatedStyle(() => ({
    // Gone a little before the end, when the screen changes
    opacity: interpolate(presence.get(), [0.1, 0.8], [0, 1], "clamp"),
  }));
  const catStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - presence.get()) * catHeight * CAT_DROP }],
  }));
  const controlsStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - presence.get()) * CONTROLS_DROP }],
  }));

  return { isLeaving, leaveThen, screenStyle, catStyle, controlsStyle };
}
