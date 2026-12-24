import {
  getAvailableMemory,
  nativeSpeech,
  type Playback,
} from "@/modules/ai-native";
import { aiError, aiInfo } from "@/shared/ai/log";
import {
  autoLoadLastModel,
  getAvailableModels,
  getVoicePath,
  isVoicePackDownloaded,
  loadModel,
  WHISPER_CATALOG,
} from "@/shared/ai/models";
import { getActiveContext, getWhisperRuntime } from "@/shared/ai/stt";
import { fail, ok, type Result } from "@/shared/utils/app-error";

/** "light" understands less, and is used when the memory is short. */
export type Listening = "full" | "light";

const MB = 1024 ** 2;
/** Peaks measured on a Snapdragon 695 with 12 seconds of speech. */
const LISTENING_BYTES = 810 * MB;
const SPEAKING_BYTES = 280 * MB;
/** Left for the rest of the phone, so Android does not close the app. */
const SPARE_BYTES = 400 * MB;
/** More threads would use the slow cores and take longer. */
const THREADS = 2;

let listening: Listening | null = null;
let ownsWhisper = false;
let canSpeak = false;

/** Loading and releasing run one at a time, in the order they were asked. */
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(run: () => Promise<T>): Promise<T> {
  const result = queue.then(run);
  queue = result.catch(() => {});
  return result;
}

/** Whisper, if the person has one, takes the place of the voice pack. */
async function loadWhisper(): Promise<boolean> {
  if (getWhisperRuntime().isModelLoaded()) return true;
  const models = await getAvailableModels();
  if (!models.success) return false;
  const downloaded = models.data.map(({ id }) => id);
  const [lightest] = WHISPER_CATALOG.filter(({ id }) =>
    downloaded.includes(id),
  ).sort((a, b) => a.estimatedRamBytes - b.estimatedRamBytes);
  if (!lightest) return false;

  ownsWhisper = true;
  return (
    (await autoLoadLastModel("bin")).success ||
    (await loadModel(lightest.id)).success
  );
}

async function free(): Promise<void> {
  listening = null;
  canSpeak = false;
  await nativeSpeech?.releaseSpeech();
  if (ownsWhisper) await getWhisperRuntime().unloadModel();
  ownsWhisper = false;
}

async function openSpeaking(): Promise<void> {
  if (canSpeak) return;
  await native().loadSpeaking(getVoicePath("speaking"), THREADS);
  canSpeak = true;
}

/** Opens only what is needed to hear a voice, without listening. */
export function loadSpeaking(): Promise<Result<void>> {
  return inOrder(async () => {
    if (!isVoicePackDownloaded()) {
      return fail("NOT_READY", "A voz ainda não foi baixada.");
    }
    try {
      await openSpeaking();
      return ok(undefined);
    } catch (error) {
      aiError("SPEECH:load-failed", (error as Error)?.message);
      return fail("LOAD_FAILED", "Falha ao abrir a voz.", error);
    }
  });
}

/** Opens the models that listen and speak, choosing by the free memory. */
export function loadSpeech(): Promise<Result<Listening>> {
  return inOrder(async () => {
    if (listening) return ok(listening);
    if (!nativeSpeech || !isVoicePackDownloaded()) {
      return fail("NOT_READY", "A voz ainda não foi baixada.");
    }

    const available = getAvailableMemory() ?? 0;
    const isFull = available >= LISTENING_BYTES + SPEAKING_BYTES + SPARE_BYTES;
    aiInfo("SPEECH:load", `full=${isFull}`, { available });
    try {
      if (isFull) {
        await nativeSpeech.loadListening(getVoicePath("listening"), THREADS);
      } else if (!(await loadWhisper())) {
        return fail(
          "INSUFFICIENT_MEMORY",
          "Não há memória livre para conversar por voz. Feche outros apps e tente de novo.",
        );
      }
      await openSpeaking();
    } catch (error) {
      aiError("SPEECH:load-failed", (error as Error)?.message);
      await free();
      return fail("LOAD_FAILED", "Falha ao abrir a voz.", error);
    }
    listening = isFull ? "full" : "light";
    return ok(listening);
  });
}

/** Stops the sound now, and frees the models when their work ends. */
export function releaseSpeech(): Promise<void> {
  stopSpeaking();
  return inOrder(free);
}

/** Takes 16-bit mono audio at 16 kHz, which never leaves the memory. */
export async function transcribe(
  audio: Int16Array,
  signal: AbortSignal,
): Promise<string> {
  if (listening === "full") {
    return nativeSpeech!.transcribe(
      new Uint8Array(audio.buffer, audio.byteOffset, audio.byteLength),
    );
  }

  const context = getActiveContext();
  if (!context.success) throw new Error(context.error.message);
  const job = context.data.transcribeData(audio.buffer as ArrayBuffer, {
    language: "pt",
  });
  const stop = () => void job.stop();
  signal.addEventListener("abort", stop);
  try {
    return (await job.promise).result ?? "";
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

const native = () => {
  if (!nativeSpeech) throw new Error("The native module is not available");
  return nativeSpeech;
};

/** Resolves with what `play` needs, or null when it was stopped meanwhile. */
export async function synthesize(
  sentence: string,
  speaker: number,
): Promise<number | null> {
  return native().synthesize(sentence, speaker);
}

/** Resolves when the sound ends or is stopped. */
export async function play(sound: number): Promise<Playback> {
  return native().play(sound);
}

/** Stops the sound, drops what was waiting and gives the audio back. */
export function stopSpeaking(): void {
  nativeSpeech?.stopSpeaking();
  void nativeSpeech?.endSpeaking();
}
