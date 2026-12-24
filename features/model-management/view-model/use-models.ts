import { VOICE_TERMS_NOTICE } from "@/features/voice/model/voice-credits";
import {
  downloadModelById,
  downloadVoicePack,
  findModelById,
  findWhisperModelById,
  getOfferedModels,
  getDownloadedModels,
  isVoicePackDownloaded,
  removeDownloadedModel,
  removeVoicePack,
  VOICE_PACK_BYTES,
  WHISPER_CATALOG,
  type Model,
} from "@/shared/ai/models";
import { releaseSpeech } from "@/shared/ai/speech";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModelItemStatus } from "./types";

export type CatalogEntry = Model & {
  modelCategory: "llm" | "voice" | "whisper";
};

/** Listening and speaking come together, so they are one item of the list. */
const VOICE_PACK: CatalogEntry = {
  id: "voice-pack",
  displayName: "Escuta e voz da Sombra",
  description: `Para conversar por voz sem internet. ${VOICE_TERMS_NOTICE}`,
  downloadLink: "",
  fileSizeBytes: VOICE_PACK_BYTES,
  estimatedRamBytes: 1100 * 1024 * 1024,
  modelType: "bin",
  modelCategory: "voice",
};

export function useModels() {
  const [isLoading, setIsLoading] = useState(false);
  const [downloadingModelId, setDownloadingModelId] = useState<string | null>(
    null,
  );
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [downloadedModelIds, setDownloadedModelIds] = useState<string[]>([]);

  const catalog = useMemo((): CatalogEntry[] => {
    try {
      const llm: CatalogEntry[] = getOfferedModels(downloadedModelIds).map(
        (m) => ({
          ...m,
          modelCategory: "llm" as const,
        }),
      );
      const whisper: CatalogEntry[] = WHISPER_CATALOG.map((m) => ({
        ...m,
        modelCategory: "whisper" as const,
      }));
      return [...llm, VOICE_PACK, ...whisper];
    } catch (error) {
      console.error("Failed to load model catalog", error);
      return [];
    }
  }, [downloadedModelIds]);

  useEffect(() => {
    let isMounted = true;

    const loadDownloadedModels = async () => {
      try {
        const result = await getDownloadedModels();
        if (!result.success) throw new Error(result.error.message);
        if (isMounted) {
          setDownloadedModelIds([
            ...Object.keys(result.data),
            ...(isVoicePackDownloaded() ? [VOICE_PACK.id] : []),
          ]);
        }
      } catch (error) {
        console.error("Failed to read downloaded models", error);
        if (isMounted) {
          setDownloadedModelIds([]);
        }
      }
    };

    loadDownloadedModels();

    return () => {
      isMounted = false;
    };
  }, [refreshKey]);

  const filteredCatalog = useMemo((): CatalogEntry[] => {
    try {
      if (!searchQuery.trim()) return catalog;

      const query = searchQuery.toLowerCase();

      return catalog.filter(
        (model) =>
          model.displayName.toLowerCase().includes(query) ||
          model.description.toLowerCase().includes(query) ||
          (("bytes" in model ? model.bytes : undefined) ?? "")
            .toLowerCase()
            .includes(query),
      );
    } catch (error) {
      console.error("Failed to filter model catalog", error);
      return catalog;
    }
  }, [catalog, searchQuery]);

  const downloadedModelIdSet = useMemo(
    () => new Set(downloadedModelIds),
    [downloadedModelIds],
  );

  const downloadModel = useCallback(async (modelId: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      if (modelId === VOICE_PACK.id) {
        setDownloadingModelId(modelId);
        setDownloadProgress(0);
        const pack = await downloadVoicePack(setDownloadProgress);
        if (!pack.success) setErrorMessage(pack.error.message);
        return;
      }

      const model = findModelById(modelId) ?? findWhisperModelById(modelId);
      if (!model) {
        setErrorMessage("Modelo não encontrado no catálogo.");
        return;
      }

      setDownloadingModelId(modelId);
      setDownloadProgress(0);

      const result = await downloadModelById(
        modelId,
        model.downloadLink,
        model.modelType,
        (info) => {
          setDownloadProgress(Math.round(info.progress));
        },
      );

      if (!result.success) {
        setErrorMessage(result.error.message);
      }
    } catch (error) {
      console.error("Failed to download model", error);
      setErrorMessage("Falha ao baixar modelo.");
    } finally {
      setDownloadingModelId(null);
      setRefreshKey((v) => v + 1);
      setIsLoading(false);
    }
  }, []);

  const removeModel = useCallback(async (modelId: string) => {
    setErrorMessage(null);
    try {
      if (modelId === VOICE_PACK.id) {
        await releaseSpeech();
        removeVoicePack();
        return;
      }
      const result = await removeDownloadedModel(modelId);
      if (!result.success) {
        setErrorMessage(result.error.message);
      }
    } catch (error) {
      console.error("Failed to remove model", error);
      setErrorMessage("Falha ao remover modelo.");
    } finally {
      setRefreshKey((v) => v + 1);
    }
  }, []);

  const statuses = useMemo(() => {
    if (!filteredCatalog.length) return {};

    const nextStatuses: Record<string, ModelItemStatus> = {};

    for (const { id } of filteredCatalog) {
      const isDownloading = downloadingModelId === id;
      const isDownloaded = downloadedModelIdSet.has(id);

      nextStatuses[id] = isDownloading
        ? {
            status: "downloading",
            progress: downloadProgress,
            isLowRam: false,
          }
        : {
            status: isDownloaded ? "downloaded" : "not-downloaded",
            progress: isDownloaded ? 100 : 0,
            isLowRam: false,
          };
    }

    return nextStatuses;
  }, [
    filteredCatalog,
    downloadingModelId,
    downloadProgress,
    downloadedModelIdSet,
  ]);

  return useMemo(
    () => ({
      // State
      catalog: filteredCatalog,
      downloadedModelIds,
      statuses,
      isLoading,
      downloadingModelId,
      downloadProgress,
      errorMessage,
      searchQuery,

      // Actions
      downloadModel,
      removeModel,
      setSearchQuery,
    }),
    [
      filteredCatalog,
      downloadedModelIds,
      statuses,
      isLoading,
      downloadingModelId,
      downloadProgress,
      errorMessage,
      searchQuery,
      downloadModel,
      removeModel,
    ],
  );
}
