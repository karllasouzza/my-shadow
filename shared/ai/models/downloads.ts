import { aiDebug, aiError, aiInfo } from "@/shared/ai/log";
import { Result, createError, err, ok } from "@/shared/utils/app-error";
import * as FileSystem from "expo-file-system/legacy";
import {
  MODEL_TYPES,
  ensureModelsDirectory,
  findModelPath,
  getModelPath,
  getModelsDirectory,
  modelExists,
} from "./paths";
import { getTextEngine } from "@/shared/ai/text-generation";
import { DownloadedModelInfo, ModelType, OnDownloadProgress } from "./types";

// In-memory cache for downloaded models to avoid frequent disk reads.
// Cache is short-lived and updated on download/remove.
let downloadedModelsCache: {
  ts: number;
  map: Record<string, DownloadedModelInfo>;
} | null = null;
const CACHE_TTL_MS = 10000; // 10s

// Active download tasks tracked in-memory for concurrent download support.
interface DownloadTask {
  promise: Promise<Result<string>>;
  progress: number;
  abortController: AbortController;
  /** The underlying DownloadResumable, used for cancellation */
  resumable: FileSystem.DownloadResumable | null;
}

const activeDownloads = new Map<string, DownloadTask>();

export function invalidateDownloadedModelsCache() {
  downloadedModelsCache = null;
  aiDebug("STORAGE:cache:invalidate", "cache invalidated");
}

/** Clears all active downloads — for testing only. */
export function _clearActiveDownloadsForTesting() {
  activeDownloads.clear();
}

/**
 * Downloads a model using createDownloadResumable.
 * Concurrent calls for the same modelId return the existing promise.
 */
export async function downloadModelById(
  modelId: string,
  link: string,
  modelType: ModelType,
  onProgress?: OnDownloadProgress,
): Promise<Result<string>> {
  // Deduplication: return existing task if already downloading
  const existing = activeDownloads.get(modelId);
  if (existing) {
    aiDebug("DOWNLOAD:dedup", `returning existing task for modelId=${modelId}`);
    return existing.promise;
  }

  const abortController = new AbortController();
  const task: DownloadTask = {
    promise: null as unknown as Promise<Result<string>>,
    progress: 0,
    abortController,
    resumable: null,
  };

  const promise = _doDownload(modelId, link, modelType, onProgress, task);
  task.promise = promise;
  activeDownloads.set(modelId, task);

  return promise;
}

async function _doDownload(
  modelId: string,
  link: string,
  modelType: ModelType,
  onProgress: OnDownloadProgress | undefined,
  task: DownloadTask,
): Promise<Result<string>> {
  try {
    await ensureModelsDirectory();
    const start = Date.now();
    const destUri = getModelPath(modelId, modelType);
    // With the final name, a download cut by closing the app would look whole
    const partialUri = `${destUri}.partial`;
    const fileInfo = await FileSystem.getInfoAsync(destUri);

    if (fileInfo.exists) {
      aiDebug("DOWNLOAD:skip", `model already exists: ${modelId}`, { destUri });
      _updateCache(modelId, destUri, modelType);
      activeDownloads.delete(modelId);
      onProgress?.({ modelId, progress: 100 });
      return ok(destUri);
    }

    aiInfo("DOWNLOAD:start", `modelId=${modelId}`, { modelId, link });
    onProgress?.({ modelId, progress: 0 });
    task.progress = 0;

    const downloadResumable = FileSystem.createDownloadResumable(
      link,
      partialUri,
      {},
      (progress) => {
        if (task.abortController.signal.aborted) return;
        const { totalBytesExpectedToWrite, totalBytesWritten } = progress;
        const percent =
          totalBytesExpectedToWrite > 0
            ? Math.round((totalBytesWritten / totalBytesExpectedToWrite) * 100)
            : 0;
        task.progress = percent;
        aiDebug("DOWNLOAD:progress", `modelId=${modelId} pct=${percent}`, {
          modelId,
          percent,
        });
        onProgress?.({ modelId, progress: percent });
      },
    );

    task.resumable = downloadResumable;

    // Check if already aborted before starting
    if (task.abortController.signal.aborted) {
      await _deletePartialFile(partialUri);
      activeDownloads.delete(modelId);
      return err(
        createError("STORAGE_ERROR", "Download cancelado.", { modelId }),
      );
    }

    const result = await downloadResumable.downloadAsync();

    if (task.abortController.signal.aborted) {
      await _deletePartialFile(partialUri);
      activeDownloads.delete(modelId);
      return err(
        createError("STORAGE_ERROR", "Download cancelado.", { modelId }),
      );
    }

    // An error page of the server also arrives as a file
    if (result?.status !== 200) {
      await _deletePartialFile(partialUri);
      activeDownloads.delete(modelId);
      aiError("DOWNLOAD:error", `modelId=${modelId} status=${result?.status}`);
      return err(
        createError("STORAGE_ERROR", "Falha ao baixar o modelo.", { modelId }),
      );
    }

    await FileSystem.moveAsync({ from: partialUri, to: destUri });

    const duration = Date.now() - start;
    aiInfo(
      "DOWNLOAD:done",
      `modelId=${modelId} destUri=${destUri} duration_ms=${duration}`,
      { modelId, destUri, duration_ms: duration },
    );

    _updateCache(modelId, destUri, modelType);
    task.progress = 100;
    activeDownloads.delete(modelId);
    onProgress?.({ modelId, progress: 100 });
    return ok(destUri);
  } catch (error) {
    await _deletePartialFile(`${getModelPath(modelId, modelType)}.partial`);
    activeDownloads.delete(modelId);
    aiError(
      "DOWNLOAD:error",
      `modelId=${modelId} error=${(error as Error)?.message}`,
      { error: (error as Error)?.message },
    );
    return err(
      createError(
        "STORAGE_ERROR",
        "Falha ao baixar o modelo. Verifique sua conexão.",
        { modelId, link },
        error as Error,
      ),
    );
  }
}

function _updateCache(
  modelId: string,
  localPath: string,
  modelType: ModelType,
) {
  downloadedModelsCache = downloadedModelsCache ?? { ts: Date.now(), map: {} };
  downloadedModelsCache.map[modelId] = { modelId, localPath, modelType };
  downloadedModelsCache.ts = Date.now();
}

async function _deletePartialFile(uri: string): Promise<void> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch {
    // best-effort cleanup
  }
}

/** Downloads one file to an exact place. Rejects when it does not arrive whole. */
export async function downloadFile(
  url: string,
  targetUri: string,
  onBytes: (bytesWritten: number) => void,
): Promise<void> {
  const response = await FileSystem.createDownloadResumable(
    url,
    targetUri,
    {},
    ({ totalBytesWritten }) => onBytes(totalBytesWritten),
  ).downloadAsync();
  if (response?.status !== 200) {
    throw new Error(`Download failed with status ${response?.status}`);
  }
}

/**
 * Returns the current download progress (0–100) for an active download, or null.
 */
export function getDownloadProgress(modelId: string): number | null {
  const task = activeDownloads.get(modelId);
  return task ? task.progress : null;
}

/**
 * Lists all downloaded models (both .gguf and .bin).
 */
export async function getDownloadedModels(): Promise<
  Result<Record<string, DownloadedModelInfo>>
> {
  try {
    // Return cache when fresh
    if (
      downloadedModelsCache &&
      Date.now() - downloadedModelsCache.ts < CACHE_TTL_MS
    ) {
      aiDebug(
        "STORAGE:cache:hit",
        `found=${Object.keys(downloadedModelsCache.map).length}`,
      );
      return ok(downloadedModelsCache.map);
    }

    const modelsDir = getModelsDirectory();
    const info = await FileSystem.getInfoAsync(modelsDir);
    if (!info.exists) {
      downloadedModelsCache = { ts: Date.now(), map: {} };
      return ok({});
    }

    const files = await FileSystem.readDirectoryAsync(modelsDir);
    const map = files.reduce(
      (acc, name) => {
        if (name.endsWith(".gguf")) {
          const modelId = name.replace(/\.gguf$/, "");
          acc[modelId] = {
            modelId,
            localPath: modelsDir + name,
            modelType: "gguf",
          };
        } else if (name.endsWith(".bin")) {
          const modelId = name.replace(/\.bin$/, "");
          acc[modelId] = {
            modelId,
            localPath: modelsDir + name,
            modelType: "bin",
          };
        }
        return acc;
      },
      {} as Record<string, DownloadedModelInfo>,
    );

    downloadedModelsCache = { ts: Date.now(), map };
    aiDebug("STORAGE:list", `found=${Object.keys(map).length}`);
    return ok(map);
  } catch (error) {
    aiError("STORAGE:list:error", "Failed to list downloaded models", {
      error: (error as Error)?.message,
    });
    return err(
      createError(
        "STORAGE_ERROR",
        "Falha ao listar modelos baixados",
        {},
        error as Error,
      ),
    );
  }
}

/**
 * Checks if a model is downloaded (tries both .gguf and .bin).
 */
export async function isModelDownloaded(modelId: string): Promise<boolean> {
  return modelExists(modelId);
}

/**
 * Returns local path or null (checks both .gguf and .bin).
 */
export async function getModelLocalPath(
  modelId: string,
): Promise<string | null> {
  // Try cache first
  if (
    downloadedModelsCache &&
    Date.now() - downloadedModelsCache.ts < CACHE_TTL_MS
  ) {
    const entry = downloadedModelsCache.map[modelId];
    if (entry) {
      const info = await FileSystem.getInfoAsync(entry.localPath);
      if (info.exists) return entry.localPath;
      // stale cache entry
      delete downloadedModelsCache.map[modelId];
      downloadedModelsCache.ts = Date.now();
    }
  }

  return findModelPath(modelId);
}

/**
 * Removes a downloaded model, unloading from both runtimes if needed.
 */
export async function removeDownloadedModel(
  modelId: string,
): Promise<Result<void>> {
  try {
    aiInfo("REMOVE:start", `modelId=${modelId}`);

    // Unload from LLM runtime if loaded
    const engine = getTextEngine();
    if (engine.getState().modelId === modelId) {
      aiDebug(
        "REMOVE:unload",
        `model is loaded in LLM runtime, unloading: ${modelId}`,
      );
      await engine.unloadModel();
    }

    await engine.forgetModel(modelId);

    // Loaded here so that downloads work even when the voice library does not
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getWhisperRuntime } = require("@/shared/ai/stt") as {
        getWhisperRuntime: () => {
          isModelLoaded: (id?: string) => boolean;
          unloadModel: () => Promise<unknown>;
        };
      };
      const whisperRuntime = getWhisperRuntime();
      if (whisperRuntime.isModelLoaded(modelId)) {
        aiDebug(
          "REMOVE:unload",
          `model is loaded in Whisper runtime, unloading: ${modelId}`,
        );
        await whisperRuntime.unloadModel();
      }
    } catch {
      aiDebug("REMOVE:unload", "Whisper runtime not available");
    }

    // Try to find and delete the file (both extensions)
    let deleted = false;
    for (const type of MODEL_TYPES) {
      const uri = getModelPath(modelId, type);
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists) {
        await FileSystem.deleteAsync(uri);
        aiInfo("REMOVE:done", `modelId=${modelId} removed`, { uri });
        deleted = true;
        // update cache
        if (downloadedModelsCache?.map[modelId]) {
          delete downloadedModelsCache.map[modelId];
          downloadedModelsCache.ts = Date.now();
          aiDebug("STORAGE:cache:update", `removed ${modelId}`);
        }
        break;
      }
    }

    if (!deleted) {
      aiDebug("REMOVE:skip", `model not found: ${modelId}`);
    }

    return ok(undefined);
  } catch (error) {
    return err(
      createError(
        "STORAGE_ERROR",
        "Falha ao remover modelo.",
        { modelId },
        error as Error,
      ),
    );
  }
}
