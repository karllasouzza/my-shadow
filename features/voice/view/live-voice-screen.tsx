import { HelpContacts } from "@/features/chat/components/help-contacts";
import { VOICE_PACK_BYTES } from "@/shared/ai/models";
import { CircularProgress } from "@/features/model-management/components/circular-progress";
import { COUNTDOWN_SECONDS } from "@/features/voice/model/idle-clock";
import { CatPortrait } from "@/components/cat/cat-portrait";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { openConversation } from "@/features/chat/navigation";
import type { Caption } from "@/features/voice/model/captions";
import {
  NOTICES,
  type VoicePhase,
} from "@/features/voice/model/live-voice-session";
import {
  canLeaveApp,
  useIsCallWindowOpen,
} from "@/features/voice/service/live-call";
import { useCountdownNotice } from "@/features/voice/view/use-countdown-notice";
import { useCallPresence } from "@/features/voice/view/use-call-presence";
import { PHASE_MOODS } from "@/features/voice/view/phase-moods";
import {
  isHeadphoneMode,
  setHeadphoneMode,
} from "@/features/voice/service/voice-choice";
import type { VoiceBlocker } from "@/features/voice/view-model/use-live-voice";
import {
  endVoiceCall,
  getVoiceCall,
  openVoiceCall,
  useVoiceCall,
} from "@/features/voice/view-model/voice-call";
import { DAILY_QUESTIONS } from "@/features/widgets/daily-question";
import { getCat } from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Check,
  Hand,
  Headphones,
  MessageCircle,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  type LucideIcon,
} from "lucide-react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Linking, ScrollView, View } from "react-native";
import { toast } from "sonner-native";
import Animated, {
  useAnimatedStyle,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const KEEP_AWAKE_TAG = "live-voice";
/** The whole face fits in the width up to this height. */
const CAT_HEIGHT_PER_WIDTH = 1.35;
/** The rest of the picture is for the name, above the ears. */
const CAT_PICTURE_SHARE = 0.8;
const HALO_SIZE = 340;
/** Loudness of a normal voice close to the phone. */
const LOUD_LEVEL = 0.15;

const PHASES: Record<VoicePhase, { title: string; action: string }> = {
  listening: { title: "Estou ouvindo", action: "Pausar" },
  hearing: {
    title: "Pode falar",
    action: "Já falei",
  },
  transcribing: { title: "Entendendo", action: "Pausar" },
  thinking: { title: "Pensando", action: "Pausar" },
  speaking: { title: "Minha vez", action: "Pausar" },
  paused: { title: "Em pausa", action: "Continuar" },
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
    title: "Ainda não tenho voz",
    message: `Baixe a escuta e a voz uma vez, ${Math.round(VOICE_PACK_BYTES / 1024 ** 2)} MB, para conversarmos sem internet.`,
    action: "Ver o download",
  },
  memory: {
    title: "Falta memória livre",
    message:
      "Não há memória livre para conversar por voz. Feche outros apps e tente de novo.",
    action: "Tentar de novo",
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
      "Nesta conversa, ele fica aberto até você pausar ou encerrar, mesmo fora do app.",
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

/** Subtitles over the picture. The line being said comes first and stands out. */
function VoiceCaption({ lines: [now, next] }: { lines: Caption }) {
  const line = "text-center text-xl leading-8 text-white";
  return (
    <View className="min-h-16">
      <Text className={cn(line, "font-bold")} numberOfLines={1}>
        {now}
      </Text>
      <Text className={cn(line, "opacity-70")} numberOfLines={1}>
        {next}
      </Text>
    </View>
  );
}

interface CallButtonProps {
  icon: LucideIcon;
  label: string;
  /** For screen readers, when the label alone does not say what it does. */
  description?: string;
  variant?: "secondary" | "destructive" | "default";
  /** Seconds until it happens by itself. */
  countdown?: number | null;
  onPress: () => void;
}

function CallButton({
  icon,
  label,
  description = label,
  variant = "secondary",
  countdown = null,
  onPress,
}: CallButtonProps) {
  return (
    <View className="flex-1 items-center gap-1.5">
      {countdown !== null && (
        <View
          className="absolute -top-1.5"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <CircularProgress
            progress={(1 - countdown / COUNTDOWN_SECONDS) * 100}
            size={76}
            strokeWidth={4}
          />
        </View>
      )}
      <Button
        variant={variant}
        className="h-16 w-16 rounded-full px-0"
        onPress={onPress}
        accessibilityLabel={description}
      >
        {countdown === null ? (
          <Icon as={icon} className="size-7" />
        ) : (
          <Text
            className="text-2xl font-bold"
            importantForAccessibility="no"
            accessibilityElementsHidden
          >
            {countdown}
          </Text>
        )}
      </Button>
      <Text className="text-sm" accessible={false}>
        {label}
      </Text>
    </View>
  );
}

/** Chooses what stays outside the app: the window with the cat or the notice. */
function HeadphoneButton() {
  const isOn = useValue(isHeadphoneMode);
  return (
    <Button
      variant={isOn ? "default" : "ghost"}
      size="icon"
      onPress={() => {
        setHeadphoneMode(!isOn);
        toast.info(
          isOn
            ? `Ao sair do app, ${getCat().the} fica em uma janelinha.`
            : "Modo fone: ao sair do app, fica só a notificação.",
        );
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel="Modo fone, sem janelinha fora do app"
    >
      <Icon
        as={Headphones}
        className={cn(
          "size-6",
          isOn ? "text-primary-foreground" : "text-wall-foreground",
        )}
      />
    </Button>
  );
}

export function LiveVoiceScreen() {
  const insets = useSafeAreaInsets();
  const cat = useValue(getCat);
  const [picture, setPicture] = useState({ width: 0, height: 0 });
  const { conversationId, pergunta } = useLocalSearchParams<{
    conversationId?: string;
    pergunta?: string;
  }>();
  // Links can come from outside the app, so only known questions are accepted.
  const question = DAILY_QUESTIONS.find((known) => known === pergunta);
  const { isActive, voice: current } = useVoiceCall();
  const [last, setLast] = useState(current);
  if (current && current !== last) setLast(current);
  /** What was on the screen stays while the call closes. */
  const hasEnded = !isActive && last !== null;
  const voice = current ?? (hasEnded ? last : null);
  const state = voice?.state ?? null;
  const blocker = voice?.blocker ?? null;
  const textRef = useRef<ScrollView>(null);

  // Help has to be read at once, and without sound only the text is left
  const isReplyWhole = !!voice?.helpRisk || state?.notice === NOTICES.speech;

  useEffect(() => {
    openVoiceCall({ conversationId: conversationId || null, question });
    // Without it there is no conversation to go back to
    return () => {
      if (getVoiceCall().voice?.blocker) endVoiceCall();
    };
  }, [conversationId, question]);

  const catHeight = Math.min(
    picture.width * CAT_HEIGHT_PER_WIDTH,
    picture.height * CAT_PICTURE_SHARE,
  );
  const { isLeaving, leaveThen, screenStyle, catStyle, controlsStyle } =
    useCallPresence(catHeight);

  const goOn = useCallback(() => {
    const { voice, options } = getVoiceCall();
    const id = voice?.getConversationId() ?? options.conversationId;
    if (id) openConversation(id);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);
  const leave = useCallback(() => leaveThen(goOn), [leaveThen, goOn]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (!router.canGoBack()) return false;
          leaveThen(() => router.back());
          return true;
        },
      );
      return () => subscription.remove();
    }, [leaveThen]),
  );

  const close = endVoiceCall;

  // It can also end in the notice, with this screen open
  const hasBegun = useRef(false);
  useEffect(() => {
    if (!isActive && hasBegun.current) leave();
    hasBegun.current = isActive;
  }, [isActive, leave]);

  useCountdownNotice(current?.endsIn ?? null);

  const isInWindow = useIsCallWindowOpen();
  // The subtitles are for reading, so the screen does not turn off by itself
  const isAwake =
    !isInWindow &&
    state !== null &&
    state.phase !== "paused" &&
    !(voice?.isMuted && state.phase === "listening");
  useEffect(() => {
    if (!isAwake) return;
    // Failing here only lets the screen turn off
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [isAwake]);

  const solveBlocker = () => {
    if (blocker === "text" || blocker === "voice") router.replace("/models");
    else if (blocker === "microphone-blocked") void Linking.openSettings();
    else voice?.retry();
  };

  const isTalking = state?.phase === "thinking" || state?.phase === "speaking";
  /** Where the microphone hears the cat, only a touch can stop her. */
  const needsTouch = isTalking && !voice?.canTalkOver;

  const act = () => {
    if (!voice || !state) return;
    if (state.phase === "paused") voice.resume();
    else if (state.phase === "hearing") voice.finishTurn();
    else if (needsTouch) voice.interrupt();
    else voice.pause();
  };

  const open = blocker
    ? { ...BLOCKERS[blocker], mood: "calm" as const }
    : state
      ? {
          ...PHASES[state.phase],
          mood: PHASE_MOODS[state.phase],
          message:
            state.notice ??
            (voice?.isMuted && state.phase !== "paused"
              ? "Seu microfone está desligado. Ligue para eu ouvir você."
              : state.phase === "speaking" && voice?.canTalkOver
                ? "Para me interromper, é só falar."
                : null),
          ...(voice?.isMuted &&
            state.phase === "listening" && { title: "Não estou ouvindo" }),
          ...(needsTouch && { action: "Interromper" }),
        }
      : {
          title: "Me preparando",
          message: "Na primeira vez pode demorar um pouco.",
          mood: "calm" as const,
          action: null,
        };

  const view = hasEnded
    ? {
        ...open,
        title: "Conversa encerrada",
        message: null,
        mood: "calm" as const,
      }
    : open;

  /** The opener is said before there is any answer. */
  const hasCaption = !!state?.reply || !!state?.caption.some(Boolean);
  const hasText = !blocker && !!(state?.heard || hasCaption);

  return (
    <View
      className="flex-1 bg-background px-3"
      style={{
        paddingTop: insets.top + 8,
        paddingBottom: insets.bottom + 12,
        pointerEvents: isLeaving ? "none" : "auto",
      }}
      onTouchStart={voice?.touch}
    >
      <Animated.View style={[{ flex: 1 }, screenStyle]}>
        <View
          className="flex-1 items-center justify-end overflow-hidden rounded-3xl bg-wall"
          onLayout={({ nativeEvent }) => setPicture(nativeEvent.layout)}
        >
          <Animated.View
            style={[
              {
                width: "100%",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
              },
              catStyle,
            ]}
          >
            {voice && <VoiceHalo level={voice.level} />}
            <CatPortrait mood={view.mood} height={catHeight} />
          </Animated.View>

          <View className="absolute inset-0 justify-between p-3">
            <View className="flex-row items-start gap-2">
              {canLeaveApp ? <HeadphoneButton /> : <View className="size-11" />}
              <View
                className="flex-1 items-center pt-1"
                accessibilityLiveRegion="polite"
              >
                <Text className="text-xl font-bold text-wall-foreground">
                  {blocker ? view.title : cat.name}
                </Text>
                {!blocker && (
                  <Text className="text-wall-foreground">{view.title}</Text>
                )}
                {view.message && (
                  <Text className="mt-1 text-center text-sm leading-5 text-wall-foreground">
                    {view.message}
                  </Text>
                )}
              </View>
              {voice?.getConversationId() ? (
                <Button
                  variant="ghost"
                  size="icon"
                  onPress={leave}
                  accessibilityLabel="Ver por escrito, sem encerrar"
                >
                  <Icon
                    as={MessageCircle}
                    className="size-6 text-wall-foreground"
                  />
                </Button>
              ) : (
                <View className="size-11" />
              )}
            </View>

            {hasText && (
              <ScrollView
                ref={textRef}
                className="max-h-[60%] flex-grow-0 rounded-2xl bg-black/70"
                onContentSizeChange={() => {
                  // The newest words stay in sight while the person talks
                  if (state?.phase === "hearing")
                    textRef.current?.scrollToEnd();
                }}
                contentContainerStyle={{ padding: 12, gap: 8 }}
              >
                {state?.heard ? (
                  <Text
                    className="text-center text-white/80"
                    numberOfLines={state.phase === "hearing" ? undefined : 2}
                  >
                    {`Você: ${state.heard}`}
                  </Text>
                ) : null}
                {state && hasCaption ? (
                  isReplyWhole ? (
                    <Text className="text-center text-xl leading-8 text-white">
                      {state.reply}
                    </Text>
                  ) : (
                    <VoiceCaption lines={state.caption} />
                  )
                ) : null}
                {voice?.helpRisk && <HelpContacts risk={voice.helpRisk} />}
              </ScrollView>
            )}
          </View>
        </View>

        <Animated.View style={[{ gap: 12, paddingTop: 16 }, controlsStyle]}>
          {blocker && (
            <Button size="lg" onPress={solveBlocker}>
              <Text>{view.action}</Text>
            </Button>
          )}
          <View className="flex-row justify-center">
            {voice && state && !blocker && (
              <>
                <CallButton
                  icon={
                    state.phase === "paused"
                      ? Play
                      : state.phase === "hearing"
                        ? Check
                        : needsTouch
                          ? Hand
                          : Pause
                  }
                  label={view.action!}
                  variant={state.phase === "paused" ? "default" : "secondary"}
                  onPress={act}
                />
                <CallButton
                  icon={voice.isMuted ? MicOff : Mic}
                  label={voice.isMuted ? "Mudo" : "Microfone"}
                  description={
                    voice.isMuted ? "Ligar microfone" : "Desligar microfone"
                  }
                  variant={voice.isMuted ? "default" : "secondary"}
                  onPress={() => voice.setMuted(!voice.isMuted)}
                />
              </>
            )}
            <CallButton
              icon={PhoneOff}
              label="Encerrar"
              description="Encerrar conversa por voz"
              variant="destructive"
              countdown={isActive ? voice?.endsIn : null}
              onPress={close}
            />
          </View>
          <Text className="text-center text-xs text-muted-foreground">
            Sua voz é entendida aqui no celular e o áudio não é guardado. A voz
            {` ${cat.of} é gerada por computador.`}
          </Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
