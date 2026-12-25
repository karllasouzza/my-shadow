import { CatsCovered } from "@/components/cat/cat-canvas";
import { CatPortrait } from "@/components/cat/cat-portrait";
import { PHASE_MOODS } from "@/features/voice/view/phase-moods";
import {
  setCallWindow,
  useIsCallWindowOpen,
} from "@/features/voice/service/live-call";
import { isHeadphoneMode } from "@/features/voice/service/voice-choice";
import { useValue } from "@legendapp/state/react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { VoicePhase } from "@/features/voice/model/live-voice-session";
import {
  useLiveVoice,
  type LiveVoice,
} from "@/features/voice/view-model/use-live-voice";
import {
  endVoiceCall,
  publishVoice,
  useVoiceCall,
  type VoiceCallOptions,
} from "@/features/voice/view-model/voice-call";
import { router, usePathname } from "expo-router";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { AudioLines, PhoneOff } from "lucide-react-native";
import { memo, useEffect, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

const BAR_HEIGHT = 48;
/** Forgotten in pause, the call would keep the models and the battery busy. */
const FORGOTTEN_MS = 10 * 60_000;

const STATUS: Record<VoicePhase, string> = {
  listening: "Ouvindo você",
  hearing: "Ouvindo você",
  transcribing: "Entendendo",
  thinking: "Pensando",
  speaking: "Falando",
  paused: "Em pausa",
};

function statusOf(voice: LiveVoice | null): string {
  if (voice?.blocker) return "Toque para ver o que falta";
  const phase = voice?.state?.phase;
  if (!phase) return "Preparando";
  if (voice.isMuted && phase === "listening") return "Microfone desligado";
  return STATUS[phase];
}

/**
 * Runs the conversation. It has no picture, so it outlives the screen. It tells
 * the host about each change, and `memo` keeps that from drawing it again.
 */
const RunningCall = memo(function RunningCall({
  callKey,
  options: { conversationId, question },
}: {
  callKey: number;
  options: VoiceCallOptions;
}) {
  const voice = useLiveVoice({ conversationId, question, onEnd: endVoiceCall });
  useEffect(() => publishVoice(callKey, voice));

  const isPaused = voice.state?.phase === "paused";
  useEffect(() => {
    if (!isPaused) return;
    const timer = setTimeout(endVoiceCall, FORGOTTEN_MS);
    return () => clearTimeout(timer);
  }, [isPaused]);

  const phase = voice.blocker ? undefined : voice.state?.phase;
  const hasWindow = !useValue(isHeadphoneMode);
  useEffect(() => {
    if (!phase || !hasWindow) return;
    setCallWindow({ isPaused: phase === "paused" });
  }, [hasWindow, phase]);
  const isShown = !!phase && hasWindow;
  useEffect(() => {
    if (isShown) return () => setCallWindow(null);
  }, [isShown]);
  return null;
});

function useIsBarVisible(): boolean {
  const { isActive } = useVoiceCall();
  const isOnItsScreen = usePathname() === "/falar";
  return isActive && !isOnItsScreen;
}

/** How much lower the screens begin, for those that follow the keyboard. */
export const useVoiceCallBarHeight = (): number =>
  useIsBarVisible() ? BAR_HEIGHT : 0;

function VoiceCallBar() {
  const { voice } = useVoiceCall();
  const status = statusOf(voice);
  return (
    <View
      className="flex-row items-center bg-primary pl-4 pr-1"
      style={{ height: BAR_HEIGHT }}
    >
      <Pressable
        className="h-full flex-1 flex-row items-center gap-3"
        onPress={() => router.push("/falar")}
        accessibilityRole="button"
        accessibilityLabel={`Voltar para a conversa por voz. ${status}`}
      >
        <Icon as={AudioLines} className="size-5 text-primary-foreground" />
        <Text className="flex-1 text-primary-foreground" numberOfLines={1}>
          <Text className="font-bold text-primary-foreground">
            Conversa por voz
          </Text>
          {` · ${status}`}
        </Text>
      </Pressable>
      <Button
        variant="ghost"
        size="icon"
        onPress={endVoiceCall}
        accessibilityLabel="Encerrar conversa por voz"
      >
        <Icon as={PhoneOff} className="size-5 text-primary-foreground" />
      </Button>
    </View>
  );
}

/** All that shows while the app is a small window over the others. */
function CallWindow() {
  const { voice } = useVoiceCall();
  const [height, setHeight] = useState(0);
  const phase = voice?.state?.phase;
  return (
    <View
      className="absolute inset-0 justify-end bg-wall"
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
    >
      <CatPortrait
        mood={phase ? PHASE_MOODS[phase] : "calm"}
        height={height}
        isFloating
      />
      <Text
        className="absolute bottom-0 w-full bg-black/70 py-1 text-center text-xs font-semibold text-white"
        numberOfLines={1}
      >
        {statusOf(voice)}
      </Text>
    </View>
  );
}

/**
 * Keeps the voice conversation going over all the screens, with a bar on top of
 * those that are not its own.
 */
export function VoiceCallHost({ children }: { children: ReactNode }) {
  const { isActive, key, options } = useVoiceCall();
  const isBarVisible = useIsBarVisible();
  const insets = useSafeAreaInsets();
  const isWindow = useIsCallWindowOpen();
  return (
    <View className="flex-1">
      {isActive && <RunningCall key={key} callKey={key} options={options} />}
      {/* Reversed so that the bar, which goes away slowly, is over the screens. */}
      <View className="flex-1 flex-col-reverse">
        <SafeAreaInsetsContext.Provider
          value={isBarVisible ? { ...insets, top: 0 } : insets}
        >
          <CatsCovered.Provider value={isWindow}>
            <View className="flex-1">{children}</View>
          </CatsCovered.Provider>
        </SafeAreaInsetsContext.Provider>
        {isBarVisible && (
          <Animated.View entering={FadeIn} exiting={FadeOut}>
            <View className="bg-primary" style={{ paddingTop: insets.top }}>
              <VoiceCallBar />
            </View>
          </Animated.View>
        )}
      </View>
      {isWindow && <CallWindow />}
    </View>
  );
}
