import type { AppErrorCode } from "@/shared/utils/app-error";
import { ModelType } from "./manager";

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
