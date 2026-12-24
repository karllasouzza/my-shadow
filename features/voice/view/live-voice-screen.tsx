import { CatFigure, type CatPose } from "@/components/cat/cat-figure";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { openConversation } from "@/features/chat/navigation";
import type { VoicePhase } from "@/features/voice/model/live-voice-session";
import {
  useLiveVoice,
  type VoiceBlocker,
} from "@/features/voice/view-model/use-live-voice";
import { DAILY_QUESTIONS } from "@/features/widgets/daily-question";
import { router, useLocalSearchParams } from "expo-router";
import { MessageCircle, X } from "lucide-react-native";
import { Linking, ScrollView, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const CAT_HEIGHT = 240;
const HALO_SIZE = 260;
/** Loudness of a normal voice close to the phone. */
const LOUD_LEVEL = 0.15;

const PHASES: Record<
  VoicePhase,
  { title: string; pose: CatPose; action: string }
> = {
  listening: { title: "Estou ouvindo", pose: "listening", action: "Pausar" },
  hearing: {
    title: "Pode falar",
    pose: "listening",
    action: "Já terminei de falar",
  },
  transcribing: { title: "Entendendo", pose: "thinking", action: "Pausar" },
  thinking: { title: "Pensando", pose: "thinking", action: "Interromper" },
  speaking: { title: "Minha vez", pose: "sitting", action: "Interromper" },
  paused: { title: "Em pausa", pose: "sleeping", action: "Continuar" },
};

const BLOCKERS: Record<
  VoiceBlocker,
  { title: string; message: string; action: string }
> = {
  text: {
    title: "Falta um modelo de IA",
    message: "Baixe um modelo para eu conseguir pensar e responder.",
    action: "Escolher modelo",
  },
  voice: {
    title: "Ainda não sei ouvir",
    message:
      "Baixe um modelo de voz para eu entender sua fala dentro do celular. O Whisper Tiny é o mais leve.",
    action: "Escolher modelo de voz",
  },
  "load-failed": {
    title: "Não consegui me preparar",
    message:
      "Os modelos não abriram. Fechar outros apps libera memória e pode ajudar.",
    action: "Tentar de novo",
  },
  "microphone-denied": {
    title: "Preciso do microfone",
    message:
      "Nesta conversa, ele só fica aberto enquanto esta tela está aberta.",
    action: "Permitir microfone",
  },
  "microphone-blocked": {
    title: "O microfone está bloqueado",
    message: "Libere o microfone nas configurações do celular e volte aqui.",
    action: "Abrir configurações",
  },
};

/** The light around the cat grows with the voice of the person. */
function VoiceHalo({ level }: { level: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const strength = Math.min(1, level.get() / LOUD_LEVEL);
    return {
      transform: [
        { scale: withTiming(1 + strength * 0.15, { duration: 120 }) },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        { position: "absolute", width: HALO_SIZE, height: HALO_SIZE },
        style,
      ]}
    >
      <View className="flex-1 rounded-full bg-beam" />
    </Animated.View>
  );
}

export function LiveVoiceScreen() {
  const insets = useSafeAreaInsets();
  const { conversationId, pergunta } = useLocalSearchParams<{
    conversationId?: string;
    pergunta?: string;
  }>();
  // Links can come from outside the app, so only known questions are accepted.
  const question = DAILY_QUESTIONS.find((known) => known === pergunta);
  const voice = useLiveVoice({
    conversationId: conversationId || null,
    question,
  });
  const { state, blocker } = voice;

  const close = () => {
    const id = voice.getConversationId();
    if (id) openConversation(id);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const solveBlocker = () => {
    if (blocker === "text" || blocker === "voice") router.replace("/models");
    else if (blocker === "microphone-blocked") void Linking.openSettings();
    else voice.retry();
  };

  const act = () => {
    if (!state) return;
    if (state.phase === "paused") voice.resume();
    else if (state.phase === "hearing") voice.finishTurn();
    else if (state.phase === "thinking" || state.phase === "speaking") {
      voice.interrupt();
    } else voice.pause();
  };

  const view = blocker
    ? { ...BLOCKERS[blocker], pose: "sitting" as const }
    : state
      ? { ...PHASES[state.phase], message: state.notice }
      : {
          title: "Me preparando",
          message: "Na primeira vez pode demorar um pouco.",
          pose: "sitting" as const,
          action: null,
        };

  return (
    <View
      className="flex-1 bg-wall"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}
    >
      <View className="flex-row justify-between px-3 py-2">
        <Button
          variant="ghost"
          size="icon"
          onPress={close}
          accessibilityLabel="Encerrar conversa por voz"
        >
          <Icon as={X} className="size-6 text-wall-foreground" />
        </Button>
        {(state?.heard || conversationId) && (
          <Button variant="ghost" onPress={close}>
            <Icon as={MessageCircle} className="size-5 text-wall-foreground" />
            <Text className="text-wall-foreground">Ver por escrito</Text>
          </Button>
        )}
      </View>

      <View
        className="h-80 items-center justify-center"
        style={{ pointerEvents: "none" }}
      >
        <VoiceHalo level={voice.level} />
        <CatFigure pose={view.pose} height={CAT_HEIGHT} />
      </View>

      <View
        className="items-center gap-2 px-6"
        accessibilityLiveRegion="polite"
      >
        <Text variant="h1" className="text-wall-foreground">
          {view.title}
        </Text>
        {view.message && (
          <Text className="text-center leading-6 text-wall-foreground">
            {view.message}
          </Text>
        )}
      </View>

      <ScrollView
        className="mt-4 flex-1"
        contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}
      >
        {!blocker && state?.heard ? (
          <Text className="text-center text-wall-foreground opacity-80">
            {`Você: ${state.heard}`}
          </Text>
        ) : null}
        {!blocker && state?.reply ? (
          <Text className="text-center text-xl leading-8 text-wall-foreground">
            {state.reply}
          </Text>
        ) : null}
      </ScrollView>

      <View className="gap-3 px-5 pt-3">
        {!voice.canSpeak && !blocker && (
          <Text className="text-center text-sm text-wall-foreground">
            Este celular não tem uma voz em português que funcione sem internet,
            então respondo por escrito.
          </Text>
        )}
        {view.action && (
          <Button size="lg" onPress={blocker ? solveBlocker : act}>
            <Text>{view.action}</Text>
          </Button>
        )}
        <Text className="text-center text-sm text-wall-foreground">
          Sua voz é entendida aqui no celular. O áudio não é guardado.
        </Text>
      </View>
    </View>
  );
}
