import { VOICE_TERMS_NOTICE } from "@/features/voice/model/voice-credits";
import {
  COMPACT_LISTENING_BYTES,
  downloadCompactListening,
  downloadModelById,
  downloadVoicePack,
  findModelById,
  findWhisperModelById,
  getOfferedModels,
  getDownloadedModels,
  isCompactListeningDownloaded,
  isVoicePackDownloaded,
  removeCompactListening,
  removeDownloadedModel,
  removeVoicePack,
  VOICE_PACK_BYTES,
  WHISPER_CATALOG,
  type Model,
  noteDownloadedModel,
} from "@/shared/ai/models";
import { endVoiceCall } from "@/features/voice/view-model/voice-call";
import { releaseSpeech } from "@/shared/ai/speech";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModelItemStatus } from "./types";

export type CatalogEntry = Model & {
  modelCategory: "llm" | "voice" | "whisper";
};

/** Listening and speaking come together, so they are one item of the list. */
const VOICE_PACK: CatalogEntry = {
  id: "voice-pack",
  displayName: "Escuta e voz",
  description: `Para conversar por voz sem internet. ${VOICE_TERMS_NOTICE}`,
  downloadLink: "",
  fileSizeBytes: VOICE_PACK_BYTES,
  estimatedRamBytes: 1100 * 1024 * 1024,
  modelType: "bin",
  modelCategory: "voice",
};

const COMPACT_LISTENING: CatalogEntry = {
  id: "compact-listening",
  displayName: "Escuta leve em português",
  description:
    "Entende só português e usa bem menos memória. Depois de baixar, escuta no lugar da maior. Para eu falar, baixe também a Escuta e voz.",
  downloadLink: "",
  fileSizeBytes: COMPACT_LISTENING_BYTES,
  estimatedRamBytes: 310 * 1024 * 1024,
  modelType: "bin",
  modelCategory: "voice",
};

/** They have several files, so they are not kept with the other models. */
const VOICE_MODELS = [
  {
    entry: VOICE_PACK,
    isDownloaded: isVoicePackDownloaded,
    download: downloadVoicePack,
    remove: removeVoicePack,
  },
  {
    entry: COMPACT_LISTENING,
    isDownloaded: isCompactListeningDownloaded,
    download: downloadCompactListening,
    remove: removeCompactListening,
  },
];
const findVoiceModel = (id: string) =>
  VOICE_MODELS.find(({ entry }) => entry.id === id);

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
      return [...llm, ...VOICE_MODELS.map(({ entry }) => entry), ...whisper];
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
            ...VOICE_MODELS.filter(({ isDownloaded }) => isDownloaded()).map(
              ({ entry }) => entry.id,
            ),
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
      const voice = findVoiceModel(modelId);
      if (voice) {
        setDownloadingModelId(modelId);
        setDownloadProgress(0);
        const result = await voice.download(setDownloadProgress);
        if (!result.success) setErrorMessage(result.error.message);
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

      if (result.success) noteDownloadedModel(modelId, model.modelType);
      else setErrorMessage(result.error.message);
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
      const voice = findVoiceModel(modelId);
      if (voice) {
        endVoiceCall();
        await releaseSpeech();
        voice.remove();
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
