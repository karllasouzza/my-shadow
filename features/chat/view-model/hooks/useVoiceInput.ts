import {
  startDictation,
  type Dictation,
} from "@/features/voice/service/dictation";
import {
  askForMicrophone,
  setRecordingMode,
} from "@/features/voice/service/microphone-access";
import { getVoiceCall } from "@/features/voice/view-model/voice-call";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, AppState } from "react-native";

export type VoiceInputStatus =
  "idle" | "preparing" | "recording" | "processing";

export interface UseVoiceInputOptions {
  /** The text goes to the field, for the person to review before sending. */
  onTranscriptReady: (text: string) => void;
  onNavigateToModelDownload: () => void;
}

const ERROR_MS = 4_000;
const ERRORS = {
  "microphone-denied": "Preciso do microfone para ouvir você.",
  "microphone-blocked":
    "O microfone está bloqueado. Libere nas configurações do celular.",
  microphone: "Não consegui usar o microfone.",
  nothing: "Não entendi. Pode falar de novo?",
  transcription: "Não consegui entender o áudio.",
} as const;

export function useVoiceInput({
  onTranscriptReady,
  onNavigateToModelDownload,
}: UseVoiceInputOptions) {
  const [status, setStatus] = useState<VoiceInputStatus>("idle");
  const [partialTranscript, setPartialTranscript] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noModelPromptVisible, setNoModelPromptVisible] = useState(false);
  const dictationRef = useRef<Dictation | null>(null);
  /** Changes when a recording ends, so its late results are ignored. */
  const turnRef = useRef(0);

  const cancel = useCallback(() => {
    turnRef.current += 1;
    dictationRef.current?.cancel();
    dictationRef.current = null;
    setStatus("idle");
  }, []);

  const start = useCallback(async () => {
    const turn = ++turnRef.current;
    const isOver = () => turnRef.current !== turn;
    setErrorMessage(null);
    setSeconds(0);
    setPartialTranscript("");
    setStatus("preparing");
    try {
      const blocker = await askForMicrophone();
      if (isOver()) return;
      if (blocker) {
        setErrorMessage(ERRORS[blocker]);
        return setStatus("idle");
      }
      getVoiceCall().voice?.stop();
      await setRecordingMode(true);
      const { dictation, loaded } = await startDictation((text) => {
        if (!isOver()) setPartialTranscript(text);
      });
      if (isOver()) return dictation.cancel();
      dictationRef.current = dictation;
      setStatus("recording");
      AccessibilityInfo.announceForAccessibility("Gravação iniciada");

      const result = await loaded;
      if (isOver() || result.success) return;
      cancel();
      if (result.error.code === "NOT_READY") setNoModelPromptVisible(true);
      else setErrorMessage(result.error.message);
    } catch {
      if (isOver()) return;
      cancel();
      setErrorMessage(ERRORS.microphone);
    }
  }, [cancel]);

  const finish = useCallback(async () => {
    const dictation = dictationRef.current;
    if (!dictation) return;
    dictationRef.current = null;
    const turn = turnRef.current;
    setStatus("processing");
    AccessibilityInfo.announceForAccessibility("Gravação concluída");
    try {
      const text = await dictation.finish();
      if (turnRef.current !== turn) return;
      if (text) onTranscriptReady(text);
      else setErrorMessage(ERRORS.nothing);
    } catch {
      if (turnRef.current !== turn) return;
      setErrorMessage(ERRORS.transcription);
    }
    setStatus("idle");
  }, [onTranscriptReady]);

  const onTap = useCallback(() => {
    if (status === "idle") void start();
    else if (status === "recording") void finish();
  }, [status, start, finish]);

  // The microphone never stays open out of sight.
  useFocusEffect(useCallback(() => cancel, [cancel]));
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background") cancel();
    });
    return () => subscription.remove();
  }, [cancel]);

  useEffect(() => {
    if (status !== "recording") return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1_000);
    return () => clearInterval(timer);
  }, [status]);

  useEffect(() => {
    if (!errorMessage) return;
    const timer = setTimeout(() => setErrorMessage(null), ERROR_MS);
    return () => clearTimeout(timer);
  }, [errorMessage]);

  return {
    status,
    recordingDurationSeconds: seconds,
    errorMessage,
    noModelPromptVisible,
    onTap,
    cancel,
    dismissNoModelPrompt: useCallback(() => setNoModelPromptVisible(false), []),
    confirmModelDownload: useCallback(() => {
      setNoModelPromptVisible(false);
      onNavigateToModelDownload();
    }, [onNavigateToModelDownload]),
    /** What was understood so far, while the person talks. */
    partialTranscript,
    isCancelPreview: false,
  };
}

export type UseVoiceInputResult = ReturnType<typeof useVoiceInput>;
