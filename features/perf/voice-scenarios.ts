import { SentenceReader } from "@/features/voice/model/speech-text";
import { toVoiceMessages } from "@/features/voice/model/voice-messages";
import { prepareSpeaker } from "@/features/voice/service/speaker";
import { getActiveContext, getWhisperRuntime } from "@/shared/ai/stt";
import type { Message, TextEngine } from "@/shared/ai/text-generation";
import { Directory, File } from "expo-file-system";
import * as Speech from "expo-speech";
import * as text from "./conversation";
import type { Emit } from "./scenarios";

const WAV_HEADER_BYTES = 44;
const REPLY_TOKENS = 96;

interface VoiceRun {
  engine: TextEngine;
  emit: Emit;
  /** Folder on the phone with the `*.bin` models and the `*.wav` speeches. */
  folder: string;
  pause: () => Promise<void>;
}

const filesIn = (folder: string, extension: string) =>
  new Directory(`file://${folder}`)
    .list()
    .filter((entry): entry is File => entry instanceof File)
    .filter((file) => file.name.endsWith(extension))
    .sort((a, b) => a.name.localeCompare(b.name));

/** Each part of a spoken turn on its own, to know where the time goes. */
export async function runVoice(run: VoiceRun): Promise<void> {
  await measureTranscription(run);
  await measureReply(run);
  await measureSpeech(run);
}

async function measureTranscription({ emit, folder, pause }: VoiceRun) {
  const speeches = await Promise.all(
    filesIn(folder, ".wav").map(async (file) => ({
      name: file.name,
      audio: (await file.bytes()).slice(WAV_HEADER_BYTES).buffer,
    })),
  );
  for (const model of filesIn(folder, ".bin")) {
    const loading = performance.now();
    const loaded = await getWhisperRuntime().loadModel(
      model.name,
      `${folder}/${model.name}`,
    );
    if (!loaded.success) throw new Error(loaded.error.message);
    emit({
      event: "check",
      name: `carga ${model.name}`,
      value: { ms: Math.round(performance.now() - loading) },
    });
    await pause(); // the script reads the memory with both models

    const context = getActiveContext();
    if (!context.success) throw new Error(context.error.message);
    for (const maxThreads of [4, 2]) {
      for (const { name, audio } of speeches) {
        const start = performance.now();
        const { result } = await context.data.transcribeData(audio, {
          language: "pt",
          maxThreads,
        }).promise;
        emit({
          event: "check",
          name: `transcrição ${model.name} ${name} ${maxThreads} threads`,
          value: {
            ms: Math.round(performance.now() - start),
            // 16 kHz, 2 bytes per sample
            audioMs: Math.round(audio.byteLength / 32),
            text: result,
          },
        });
      }
    }
  }
}

async function measureReply({ engine, emit }: VoiceRun) {
  const chat: Message[] = [...text.history, text.longQuestion];
  const cases: [string, Message[]][] = [
    ["conversa nova", [text.shortQuestion]],
    ["conversa longa", chat],
  ];
  for (const [name, messages] of cases) {
    const reader = new SentenceReader();
    const start = performance.now();
    let written = "";
    let firstTokenMs = 0;
    let firstSentenceMs = 0;
    const result = await engine.generate(toVoiceMessages(messages), {
      temperature: 0,
      maxTokens: REPLY_TOKENS,
      onEvent: (event) => {
        if (event.type !== "text") return;
        firstTokenMs ||= performance.now() - start;
        written += event.token;
        if (reader.read(written).length > 0) {
          firstSentenceMs ||= performance.now() - start;
        }
      },
    });
    if (!result.success) throw new Error(result.error.message);
    emit({
      event: "check",
      name: `resposta por voz, ${name}`,
      value: {
        firstTokenMs: Math.round(firstTokenMs),
        firstSentenceMs: Math.round(firstSentenceMs),
        ...result.data.timings,
        text: written,
      },
    });
  }
}

async function measureSpeech({ emit }: VoiceRun) {
  const start = performance.now();
  const speaker = await prepareSpeaker();
  emit({
    event: "check",
    name: "busca da voz",
    value: {
      ms: Math.round(performance.now() - start),
      found: speaker !== null,
    },
  });
  if (!speaker) return;
  // The first one also wakes up the speech engine
  for (const attempt of [1, 2, 3]) {
    const asked = performance.now();
    let soundMs = 0;
    await new Promise<void>((resolve, reject) =>
      Speech.speak("Oi. Hoje eu estou aqui com você.", {
        language: "pt-BR",
        onStart: () => {
          soundMs = performance.now() - asked;
        },
        onDone: resolve,
        onError: reject,
      }),
    );
    emit({
      event: "check",
      name: `início da fala ${attempt}`,
      value: {
        soundMs: Math.round(soundMs),
        totalMs: Math.round(performance.now() - asked),
      },
    });
  }
}
