import {
  autoLoadLastModel,
  getAvailableModels,
  loadModel,
} from "@/shared/ai/model-loader";
import { WHISPER_CATALOG, getWhisperRuntime } from "@/shared/ai/stt";
import { getTextEngine } from "@/shared/ai/text-generation";

export type MissingModel = "text" | "voice" | "load-failed";

async function downloadedIds(type: "gguf" | "bin"): Promise<string[]> {
  const models = await getAvailableModels();
  if (!models.success) return [];
  return models.data
    .filter((model) => model.modelType === type)
    .map((model) => model.id);
}

async function loadTextModel(): Promise<MissingModel | null> {
  if (getTextEngine().isReady()) return null;
  const [first] = await downloadedIds("gguf");
  if (!first) return "text";
  if ((await autoLoadLastModel("gguf")).success) return null;
  return (await loadModel(first)).success ? null : "load-failed";
}

async function loadVoiceModel(): Promise<MissingModel | null> {
  if (getWhisperRuntime().isModelLoaded()) return null;
  const downloaded = await downloadedIds("bin");
  if (downloaded.length === 0) return "voice";
  if ((await autoLoadLastModel("bin")).success) return null;

  // Two models share the memory here, so start with the lightest one.
  const lightest = [...WHISPER_CATALOG]
    .sort((a, b) => a.estimatedRamBytes - b.estimatedRamBytes)
    .find((model) => downloaded.includes(model.id));
  if (!lightest) return "voice";
  return (await loadModel(lightest.id)).success ? null : "load-failed";
}

export async function loadVoiceModels(): Promise<MissingModel | null> {
  return (await loadTextModel()) ?? (await loadVoiceModel());
}

/** Gives back the memory without forgetting which voice model was chosen. */
export async function releaseVoiceModel(): Promise<void> {
  await getWhisperRuntime().unloadModel();
}
