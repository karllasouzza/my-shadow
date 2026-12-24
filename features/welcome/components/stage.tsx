import { CatFigure, type CatPose } from "@/components/cat/cat-figure";
import { WindowLight } from "@/components/cat/window-light";
import { Text } from "@/components/ui/text";
import type { CatLook } from "@/shared/profile";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** How much of the cat goes behind the panel, as if it sat there. */
const HIDDEN_CAT = 0.2;
const PANEL_OVERLAP = 28;

export interface Scene {
  pose: CatPose;
  catHeight: number;
  /** To try a look on before choosing it. */
  look?: CatLook;
  /** The whole cat, on the floor. */
  isBig?: boolean;
  /** Room above the cat for a jump. */
  headroom?: number;
}

interface StageProps extends Scene {
  label?: string | null;
  /** A small link at the top of the panel, to leave the question unanswered. */
  skip?: { label: string; onPress: () => void };
  title: string;
  children?: ReactNode;
  /** The buttons, always at the end of the screen. */
  actions: ReactNode;
}

/** The cat by the window and, under it, what it says or asks. */
export function Stage({
  pose,
  catHeight,
  look,
  isBig = false,
  headroom = 24,
  label,
  skip,
  title,
  children,
  actions,
}: StageProps) {
  const insets = useSafeAreaInsets();
  const hidden = isBig ? 0 : catHeight * HIDDEN_CAT;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          className="items-center justify-end overflow-hidden bg-wall"
          style={{
            height: insets.top + headroom + catHeight - hidden + PANEL_OVERLAP,
            paddingBottom: PANEL_OVERLAP,
          }}
        >
          {isBig && (
            <View className="absolute inset-x-0 bottom-0 h-16 bg-floor" />
          )}
          <View className="absolute right-4" style={{ top: insets.top + 8 }}>
            <WindowLight />
          </View>
          <View style={{ marginBottom: -hidden }}>
            <CatFigure pose={pose} height={catHeight} look={look} animated />
          </View>
        </View>

        <View
          className="flex-1 gap-4 rounded-t-3xl bg-background px-6 pt-6"
          style={{ marginTop: -PANEL_OVERLAP }}
        >
          {(label || skip) && (
            <View className="-mb-1 flex-row items-center justify-between">
              <Text className="text-sm text-muted-foreground">{label}</Text>
              {skip && (
                <Pressable
                  onPress={skip.onPress}
                  accessibilityRole="button"
                  hitSlop={16}
                  className="active:opacity-60"
                >
                  <Text className="text-sm text-muted-foreground underline">
                    {skip.label}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
          <Text variant="h3">{title}</Text>
          {children}
        </View>
      </ScrollView>
      {/* Outside the scroll, so the keyboard never covers the buttons */}
      <View
        className="gap-1 bg-background px-6 pt-3"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        {actions}
      </View>
      {/* What scrolls up goes behind the clock, not through it */}
      <View
        className="absolute inset-x-0 top-0 bg-wall"
        style={{ height: insets.top, pointerEvents: "none" }}
      />
    </KeyboardAvoidingView>
  );
}
