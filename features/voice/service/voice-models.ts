import {
  autoLoadLastModel,
  getAvailableModels,
  loadModel,
} from "@/shared/ai/models";
import { loadSpeech, type Listening } from "@/shared/ai/speech";
import { getTextEngine } from "@/shared/ai/text-generation";
import type { AppErrorCode } from "@/shared/utils/app-error";

export type MissingModel = "text" | "voice" | "memory" | "load-failed";

const SPEECH_PROBLEMS: Partial<Record<AppErrorCode, MissingModel>> = {
  NOT_READY: "voice",
  INSUFFICIENT_MEMORY: "memory",
};

async function downloadedTextIds(): Promise<string[]> {
  const models = await getAvailableModels();
  if (!models.success) return [];
  return models.data
    .filter((model) => model.modelType === "gguf")
    .map((model) => model.id);
}

async function loadTextModel(): Promise<MissingModel | null> {
  if (getTextEngine().isReady()) return null;
  const [first] = await downloadedTextIds();
  if (!first) return "text";
  if ((await autoLoadLastModel("gguf")).success) return null;
  return (await loadModel(first)).success ? null : "load-failed";
}

/** What stops the conversation, or how well the cat will listen. */
export type VoiceModels = { missing: MissingModel } | { listening: Listening };

/** `isWanted` is false after the screen closed, so the voice does not open. */
export async function loadVoiceModels(
  isWanted: () => boolean = () => true,
): Promise<VoiceModels | null> {
  const textProblem = await loadTextModel();
  if (textProblem) return { missing: textProblem };

  if (!isWanted()) return null;
  const speech = await loadSpeech();
  if (speech.success) return { listening: speech.data };
  return { missing: SPEECH_PROBLEMS[speech.error.code] ?? "load-failed" };
}
