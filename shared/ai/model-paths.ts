import * as FileSystem from "expo-file-system/legacy";
import type { ModelType } from "./types/manager";

const MODELS_DIR = `${FileSystem.documentDirectory}models/`;

/** Supported model types; each one is also the file extension on disk. */
export const MODEL_TYPES: readonly ModelType[] = ["gguf", "bin"];

export function getModelPath(modelId: string, modelType: ModelType): string {
  return `${MODELS_DIR}${modelId}.${modelType}`;
}

export function getModelsDirectory(): string {
  return MODELS_DIR;
}

export async function ensureModelsDirectory(): Promise<void> {
  const info = await FileSystem.getInfoAsync(MODELS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(MODELS_DIR, { intermediates: true });
  }
}

/** Finds the model file on disk, whatever its type. */
export async function findModelPath(modelId: string): Promise<string | null> {
  for (const modelType of MODEL_TYPES) {
    const path = getModelPath(modelId, modelType);
    const info = await FileSystem.getInfoAsync(path);
    if (info.exists) return path;
  }
  return null;
}

export async function modelExists(modelId: string): Promise<boolean> {
  return (await findModelPath(modelId)) !== null;
}
