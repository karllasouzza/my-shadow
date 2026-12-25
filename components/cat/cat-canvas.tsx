import { useUserPreferences } from "@/context/user-preferences/context";
import type { CatLook } from "@/shared/profile";
import { useIsFocused } from "expo-router";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { PixelRatio, View, type LayoutChangeEvent } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { CatCamera } from "./cat-framing";
import type { CatStage, CatState, CatTile, DrawingArea } from "./cat-stage";

const FRAME_SECONDS = 1 / 30;
/** Several cats are drawn one by one, so they get fewer frames. */
const TILES_FRAME_SECONDS = 1 / 20;
/** After a pause the cat goes on from where it was, without a jump. */
const LONGEST_FRAME_SECONDS = 0.1;
/**
 * Android has no smooth edges in this kind of view, so the cat is drawn larger
 * and shrunk to fit.
 */
const OVERSIZE = 1.5;
const SHADOW_COLORS = { light: "#6D65B8", dark: "#17132F" };

/** Once the 3D fails, the whole app uses the still images. */
let isBroken = false;

interface CatCanvasProps {
  state: CatState;
  look?: CatLook;
  camera: CatCamera;
  /** The same cat in several places and looks, instead of one that fills it. */
  tiles?: readonly CatTile[];
  /** Tells when the cat appears and when it is gone. */
  onVisibleChange?: (visible: boolean) => void;
  /** Tells that there will be no animated cat on this phone. */
  onUnavailable?: () => void;
}

type Size = { width: number; height: number };

function Canvas({
  state,
  look,
  camera,
  tiles,
  onVisibleChange,
  onFail,
  width,
  height,
}: CatCanvasProps & Size & { onFail: () => void }) {
  const { colorScheme } = useUserPreferences();
  const stage = useRef<CatStage | null>(null);
  const isMounted = useRef(true);
  const frame = useRef(0);
  const current = useRef({ state, camera });
  const currentLook = useRef(look);

  useEffect(() => {
    if (current.current.state === state) return;
    current.current = { state, camera };
    stage.current?.setState(state, camera);
  }, [state, camera]);

  useEffect(() => {
    if (currentLook.current === look) return;
    currentLook.current = look;
    stage.current?.setLook(look);
  }, [look]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      cancelAnimationFrame(frame.current);
      stage.current?.dispose();
      stage.current = null;
      onVisibleChange?.(false);
    };
  }, [onVisibleChange]);

  const fail = (error: unknown) => {
    // Closing in the middle of the opening is not a problem of the phone
    if (!isMounted.current) return;
    console.warn("[cat] Using the still images:", error);
    isBroken = true;
    onFail();
  };

  const play = (created: CatStage) => {
    const frameSeconds = tiles ? TILES_FRAME_SECONDS : FRAME_SECONDS;
    let last = performance.now();
    let isFirst = true;
    const loop = (now: number) => {
      if (!isMounted.current) return;
      frame.current = requestAnimationFrame(loop);
      const elapsed = (now - last) / 1000;
      // Half a screen refresh of tolerance, so 30 frames do not become 20.
      if (!isFirst && elapsed < frameSeconds - 0.008) return;
      last = now;
      try {
        created.render(Math.min(Math.max(elapsed, 0), LONGEST_FRAME_SECONDS));
        if (isFirst) onVisibleChange?.(true);
        isFirst = false;
      } catch (error) {
        cancelAnimationFrame(frame.current);
        fail(error);
      }
    };
    frame.current = requestAnimationFrame(loop);
  };

  const start = async (gl: ExpoWebGLRenderingContext) => {
    try {
      // Loaded here so that a problem in it cannot stop the app from opening.
      const { createCatStage } = await import("./cat-stage");
      if (!isMounted.current) return;
      const opening = current.current;
      const created = await createCatStage(gl as unknown as DrawingArea, {
        ...opening,
        look: currentLook.current,
        shadowColor: SHADOW_COLORS[colorScheme === "dark" ? "dark" : "light"],
        pixelRatio: PixelRatio.get() * OVERSIZE,
        tiles,
      });
      if (!isMounted.current) return created.dispose();
      // The state may have changed while the model was opening.
      const { state: wanted, camera: view } = current.current;
      if (wanted !== opening.state) created.setState(wanted, view);
      created.setLook(currentLook.current);
      stage.current = created;
      play(created);
    } catch (error) {
      fail(error);
    }
  };

  return (
    <GLView
      onContextCreate={start}
      pointerEvents="none"
      style={{
        position: "absolute",
        left: (width - width * OVERSIZE) / 2,
        top: (height - height * OVERSIZE) / 2,
        width: width * OVERSIZE,
        height: height * OVERSIZE,
        transform: [{ scale: 1 / OVERSIZE }],
      }}
    />
  );
}

/** True where something covers the cats, which then stop. */
export const CatsCovered = createContext(false);

/**
 * The animated cat, filling its parent. It draws only while its screen is in
 * front, and draws nothing if the person asked the phone for less motion.
 */
export function CatCanvas(props: CatCanvasProps) {
  const isFocused = useIsFocused();
  const isCovered = useContext(CatsCovered);
  return <MeasuredCanvas {...props} isShown={isFocused && !isCovered} />;
}

/** The same, for what is over all the screens and in none of them. */
export const FloatingCatCanvas = (props: CatCanvasProps) => (
  <MeasuredCanvas {...props} isShown />
);

function MeasuredCanvas({
  isShown,
  ...props
}: CatCanvasProps & { isShown: boolean }) {
  const isMotionReduced = useReducedMotion();
  const [size, setSize] = useState<Size | null>(null);
  const [hasFailed, setHasFailed] = useState(isBroken);

  const isUnavailable = isMotionReduced || hasFailed;
  const { onUnavailable } = props;
  useEffect(() => {
    if (isUnavailable) onUnavailable?.();
  }, [isUnavailable, onUnavailable]);

  if (isUnavailable) return null;

  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    if (width > 0 && height > 0) setSize({ width, height });
  };

  return (
    <View
      onLayout={measure}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {size && isShown && (
        <Canvas
          // A drawing area cannot change size after it opens, nor its tiles.
          key={JSON.stringify([size, props.tiles])}
          {...props}
          {...size}
          onFail={() => setHasFailed(true)}
        />
      )}
    </View>
  );
}
