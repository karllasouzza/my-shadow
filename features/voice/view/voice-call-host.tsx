import type { CatImage } from "@/components/cat/cat-images";
import { setCallWindow } from "@/features/voice/service/live-call";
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
import { AudioLines, PhoneOff } from "lucide-react-native";
import { memo, useEffect, type ReactNode } from "react";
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

/** The still cat of the small window. */
const PICTURES: Record<VoicePhase, CatImage> = {
  listening: "portrait-listening",
  hearing: "portrait-listening",
  transcribing: "portrait-thinking",
  thinking: "portrait-thinking",
  speaking: "portrait-speaking",
  paused: "portrait-asleep",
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
  const label = statusOf(voice);
  const hasWindow = !useValue(isHeadphoneMode);
  useEffect(() => {
    if (!phase || !hasWindow) return;
    setCallWindow({
      image: PICTURES[phase],
      label,
      isPaused: phase === "paused",
    });
  }, [hasWindow, label, phase]);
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

/**
 * Keeps the voice conversation going over all the screens, with a bar on top of
 * those that are not its own.
 */
export function VoiceCallHost({ children }: { children: ReactNode }) {
  const { isActive, key, options } = useVoiceCall();
  const isBarVisible = useIsBarVisible();
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1">
      {isActive && <RunningCall key={key} callKey={key} options={options} />}
      {isBarVisible && (
        <View className="bg-primary" style={{ paddingTop: insets.top }}>
          <VoiceCallBar />
        </View>
      )}
      <SafeAreaInsetsContext.Provider
        value={isBarVisible ? { ...insets, top: 0 } : insets}
      >
        <View className="flex-1">{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}
