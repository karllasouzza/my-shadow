import { nudgeCounts } from "@/features/voice/service/topics";
import {
  bringsUpTopics,
  getVoice,
  setBringsUpTopics,
  setVoice,
  VOICES,
} from "@/features/voice/service/voice-choice";
import { playSample } from "@/features/voice/service/voice-sample";
import { getVoiceCall } from "@/features/voice/view-model/voice-call";
import { VoiceSettings } from "@/features/voice/view/voice-settings";
import { isVoicePackDownloaded } from "@/shared/ai/models";
import { releaseSpeech, stopSpeaking } from "@/shared/ai/speech";
import { useValue } from "@legendapp/state/react";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";

export function VoiceSettingsScreen() {
  const router = useRouter();
  const selected = useValue(getVoice);
  const isBringingUp = useValue(bringsUpTopics);
  const nudges = useValue(nudgeCounts);
  const [isDownloaded, setIsDownloaded] = useState(isVoicePackDownloaded);

  useFocusEffect(
    useCallback(() => {
      setIsDownloaded(isVoicePackDownloaded());
      return () => {
        // The voice takes memory that the other screens need
        if (!getVoiceCall().isActive) void releaseSpeech();
      };
    }, []),
  );

  return (
    <VoiceSettings
      voices={VOICES}
      selected={selected}
      onSelect={setVoice}
      bringsUpTopics={isBringingUp}
      onBringUpTopics={setBringsUpTopics}
      nudges={nudges ?? null}
      playSample={(voice) => {
        getVoiceCall().voice?.stop();
        return playSample(voice);
      }}
      stopSample={stopSpeaking}
      isDownloaded={isDownloaded}
      onDownload={() => router.push("/models")}
      onBack={() => router.back()}
    />
  );
}
