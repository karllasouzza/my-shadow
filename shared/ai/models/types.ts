import type { AppErrorCode } from "@/shared/utils/app-error";

export type ModelType = "gguf" | "bin";

export interface Model {
  id: string;
  displayName: string;
  bytes?: string; // LLM only
  description: string;
  huggingFaceId?: string; // LLM only
  downloadLink: string;
  fileSizeBytes: number;
  estimatedRamBytes: number;
  tags?: string[];
  supportsReasoning?: boolean; // LLM only
  modelType: ModelType; // discriminator
  /** The license forbids commercial use, so the app no longer offers it. */
  isResearchOnly?: true;
  /** In test and without a download, so only who already has the file sees it. */
  isInTest?: true;
}

export type WhisperModel = Omit<
  Model,
  "bytes" | "huggingFaceId" | "tags" | "supportsReasoning"
>;

interface DownloadProgressInfo {
  modelId: string;
  progress: number;
}

export type OnDownloadProgress = (info: DownloadProgressInfo) => void;

export interface DownloadedModelInfo {
  modelId: string;
  localPath: string;
  modelType: ModelType;
}

export interface ModelLoadResult {
  success: boolean;
  error?: string;
  code?: AppErrorCode;
}

export interface AvailableModel {
  id: string;
  displayName: string;
  bytes: string;
  isLoaded: boolean;
  supportsReasoning: boolean;
  modelType: ModelType;
}
