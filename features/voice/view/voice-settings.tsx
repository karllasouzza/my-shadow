import { CatPortrait } from "@/components/cat/cat-portrait";
import {
  LicenseModal,
  type License,
} from "@/components/molecules/license-modal";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  SamplePlayer,
  type SampleState,
  type VoiceId,
} from "@/features/voice/model/sample-player";
import {
  MACHINE_VOICE_NOTICE,
  VOICE_CREDITS,
  VOICE_RULES,
  VOICE_TERMS_NOTICE,
  type VoiceCredit,
} from "@/features/voice/model/voice-credits";
import type { NudgeCounts } from "@/database/memory/types";
import { ToggleRow } from "@/features/memory/components/toggle-row";
import { cn } from "@/lib/utils";
import { getCat } from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { ArrowLeft, Play, Square } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The choices of voice must fit below the cat on small phones. */
const MAX_CAT_HEIGHT = 260;
const CAT_SCREEN_SHARE = 0.3;

const VOICE_NAMES: Record<VoiceId, string> = {
  feminina: "Voz feminina",
  masculina: "Voz masculina",
};

export interface VoiceSettingsProps {
  /** In the order they are shown. */
  voices: readonly VoiceId[];
  selected: VoiceId;
  /** Saves the choice, which applies from the next sentence on. */
  onSelect: (voice: VoiceId) => void;
  /** Whether the cat opens the calls and talks in the pauses. */
  bringsUpTopics: boolean;
  onBringUpTopics: (value: boolean) => void;
  /** Null before the first question in a pause. */
  nudges: NudgeCounts | null;
  /**
   * Says a short sentence. Resolves when it ends or is stopped, and rejects
   * when there was no sound.
   */
  playSample: (voice: VoiceId) => Promise<void>;
  stopSample: () => void;
  /** Without the voice files there is no sample, only the way to get them. */
  isDownloaded: boolean;
  onDownload: () => void;
  onBack: () => void;
}

interface VoiceRowProps {
  name: string;
  isSelected: boolean;
  isPlaying: boolean;
  canPlay: boolean;
  onSelect: () => void;
  onPlay: () => void;
}

function VoiceRow({
  name,
  isSelected,
  isPlaying,
  canPlay,
  onSelect,
  onPlay,
}: VoiceRowProps) {
  return (
    <View
      className={cn(
        "flex-row items-center rounded-3xl border-2 bg-card pr-3",
        isSelected ? "border-primary" : "border-border",
      )}
    >
      <Pressable
        onPress={onSelect}
        accessibilityRole="radio"
        accessibilityState={{ checked: isSelected }}
        className="min-h-20 flex-1 flex-row items-center gap-3 pl-5 active:opacity-70"
      >
        <View
          className={cn(
            "size-5 items-center justify-center rounded-full border-2",
            isSelected ? "border-primary" : "border-muted-foreground",
          )}
        >
          {isSelected && <View className="size-2.5 rounded-full bg-primary" />}
        </View>
        <Text className="font-semibold">{name}</Text>
      </Pressable>
      {canPlay && (
        <Button
          variant="secondary"
          size="sm"
          className="h-11"
          onPress={onPlay}
          accessibilityLabel={isPlaying ? `Parar a ${name}` : `Ouvir a ${name}`}
        >
          <Icon
            as={isPlaying ? Square : Play}
            className="size-4 text-secondary-foreground"
          />
          <Text>{isPlaying ? "Parar" : "Ouvir"}</Text>
        </Button>
      )}
    </View>
  );
}

function Credits() {
  const [opened, setOpened] = useState<License | null>(null);

  const openLicense = (credit: VoiceCredit) => {
    if (credit.licenseText) {
      setOpened({ title: credit.license, text: credit.licenseText });
    } else {
      void Linking.openURL(credit.licenseUrl);
    }
  };

  return (
    <View className="gap-4">
      <Text variant="h4">De onde vem a voz</Text>
      {VOICE_CREDITS.map((credit) => (
        <View key={credit.name} className="gap-0.5">
          <Text className="font-semibold">{credit.name}</Text>
          <Text className="text-sm text-muted-foreground">
            {`${credit.role}. Feito por ${credit.author}`}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {credit.changes}
          </Text>
          <Pressable
            onPress={() => openLicense(credit)}
            accessibilityRole={credit.licenseText ? "button" : "link"}
            className="min-h-11 justify-center self-start active:opacity-70"
          >
            <Text className="text-sm font-semibold underline">
              {`Ler a licença ${credit.license}`}
            </Text>
          </Pressable>
        </View>
      ))}
      <View className="gap-2">
        <Text className="font-semibold">Regras de uso da voz</Text>
        <Text className="text-sm text-muted-foreground">
          O Supertonic 3 segue o parágrafo 5 e o Anexo A da licença dele, e quem
          usa a voz precisa cumprir essas regras. Em resumo, é proibido usar a
          voz para:
        </Text>
        {VOICE_RULES.map((rule) => (
          <View key={rule} className="flex-row gap-2">
            <Text className="text-sm text-muted-foreground">•</Text>
            <Text className="flex-1 text-sm text-muted-foreground">{rule}</Text>
          </View>
        ))}
      </View>
      <LicenseModal license={opened} onClose={() => setOpened(null)} />
    </View>
  );
}

export function VoiceSettings({
  voices,
  selected,
  onSelect,
  bringsUpTopics,
  onBringUpTopics,
  nudges,
  playSample,
  stopSample,
  isDownloaded,
  onDownload,
  onBack,
}: VoiceSettingsProps) {
  const insets = useSafeAreaInsets();
  const cat = useValue(getCat);
  const { height: screenHeight } = useWindowDimensions();
  const [sample, setSample] = useState<SampleState>({
    playing: null,
    hasFailed: false,
  });
  const player = useMemo(
    () =>
      new SamplePlayer({
        play: playSample,
        stop: stopSample,
        onChange: setSample,
      }),
    [playSample, stopSample],
  );
  useEffect(() => () => player.stop(), [player]);

  return (
    <View className="flex-1 bg-wall" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center gap-1 px-3 py-2">
        <Button
          variant="ghost"
          size="icon"
          onPress={onBack}
          accessibilityLabel="Voltar"
        >
          <Icon as={ArrowLeft} className="size-6 text-wall-foreground" />
        </Button>
        <Text variant="h3" className="text-wall-foreground">
          Voz {cat.of}
        </Text>
      </View>

      <CatPortrait
        mood={sample.playing ? "speaking" : "calm"}
        height={Math.min(MAX_CAT_HEIGHT, screenHeight * CAT_SCREEN_SHARE)}
      />

      <View className="-mt-6 flex-1 overflow-hidden rounded-t-3xl bg-background">
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 24,
            paddingBottom: insets.bottom + 32,
            gap: 32,
          }}
        >
          <View className="gap-3">
            <View className="gap-3" accessibilityRole="radiogroup">
              {voices.map((voice) => (
                <VoiceRow
                  key={voice}
                  name={VOICE_NAMES[voice]}
                  isSelected={voice === selected}
                  isPlaying={voice === sample.playing}
                  canPlay={isDownloaded}
                  onSelect={() => onSelect(voice)}
                  onPlay={() => void player.toggle(voice)}
                />
              ))}
            </View>
            <View accessibilityLiveRegion="polite">
              <Text className="text-sm text-muted-foreground">
                {sample.hasFailed
                  ? "Não consegui tocar a amostra. Tente de novo."
                  : "A escolha vale a partir da próxima frase. A voz funciona sem internet, dentro do celular."}
              </Text>
            </View>
            <Text className="text-sm text-muted-foreground">
              {MACHINE_VOICE_NOTICE}
            </Text>
            {!isDownloaded && (
              <View className="gap-3 rounded-3xl bg-accent p-5">
                <Text className="leading-6">
                  Baixe a voz uma vez para eu falar e para você ouvir as
                  amostras.
                </Text>
                <Button onPress={onDownload}>
                  <Text>Baixar a voz</Text>
                </Button>
                <Text className="text-sm text-muted-foreground">
                  {VOICE_TERMS_NOTICE} Elas estão mais abaixo.
                </Text>
              </View>
            )}
          </View>
          <View className="gap-2">
            <ToggleRow
              title="Puxar assunto"
              description={`Na chamada, ${cat.the} começa a conversa e fala nas pausas.`}
              checked={bringsUpTopics}
              onChange={onBringUpTopics}
            />
            {nudges && (
              <Text className="text-sm text-muted-foreground">
                {`Perguntas nas pausas: ${nudges.answered} com resposta, ${nudges.ignored} sem resposta e ${nudges.cut} interrompidas. A conta fica só neste celular.`}
              </Text>
            )}
          </View>
          <Credits />
        </ScrollView>
      </View>
    </View>
  );
}
