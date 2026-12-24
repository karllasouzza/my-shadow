import { fileVault } from "@/modules/ai-native";
import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import { BuildInfo, type LlamaContext } from "llama.rn";
import { aiInfo, aiWarn } from "../log";

const MAX_TOTAL_BYTES = 512 * 1024 ** 2;
const MIN_FREE_BYTES = 1024 ** 3;

/** What must match for a saved cache to be usable. */
export interface CacheModel {
  modelId: string;
  modelBytes: number;
  cacheTypeK: string;
  cacheTypeV: string;
}

interface SavedCache {
  tokenCount: number;
  /** Where the conversation was cut to fit the context. */
  cut: number;
}

/** Stored in clear text, so it must not contain anything from the conversation. */
interface CacheHeader extends CacheModel, SavedCache {
  format: 1;
  engineVersion: string;
}

// The cache directory is not part of Android's backup
const root = () => new Directory(Paths.cache, "kv");
const temporary = () => new Directory(Paths.cache, "kv-tmp");

const modelDirectory = (modelId: string) =>
  new Directory(root(), modelId.replace(/[^\w.-]/g, "_"));

const fileName = (conversationId: string) =>
  digestStringAsync(CryptoDigestAlgorithm.SHA256, conversationId);

const nativePath = (file: File) => decodeURI(file.uri.replace("file://", ""));

const expectedHeader = (model: CacheModel) => ({
  format: 1 as const,
  engineVersion: `${BuildInfo.number}-${BuildInfo.commit}`,
  modelId: model.modelId,
  modelBytes: model.modelBytes,
  cacheTypeK: model.cacheTypeK,
  cacheTypeV: model.cacheTypeV,
});

/** llama.rn can only read and write plain files, so one exists for a moment. */
async function withPlainFile<T>(run: (plain: File) => Promise<T>): Promise<T> {
  clearTemporary();
  temporary().create({ intermediates: true, idempotent: true });
  try {
    return await run(new File(temporary(), "session"));
  } finally {
    clearTemporary();
  }
}

/** Also call it when the app starts, in case it was closed halfway. */
export function clearTemporary(): void {
  try {
    if (temporary().exists) temporary().delete();
    for (const file of savedFiles()) {
      if (file.name.endsWith(".partial")) file.delete();
    }
  } catch (error) {
    aiWarn("CACHE:temporary-left", (error as Error)?.message);
  }
}

function savedFiles(): File[] {
  if (!root().exists) return [];
  return root()
    .list()
    .flatMap((entry) => (entry instanceof Directory ? entry.list() : []))
    .filter((entry) => entry instanceof File);
}

function deleteLeastRecentlyUsed(): void {
  const files = savedFiles().sort(
    (a, b) => (b.modificationTime ?? 0) - (a.modificationTime ?? 0),
  );
  let total = 0;
  for (const file of files) {
    total += file.size;
    if (total > MAX_TOTAL_BYTES) file.delete();
  }
}

/** Returns whether the file was written; a failure only costs time later. */
export async function save(
  context: LlamaContext,
  conversationId: string,
  model: CacheModel,
  cut: number,
): Promise<boolean> {
  try {
    if (!fileVault || Paths.availableDiskSpace < MIN_FREE_BYTES) return false;

    const directory = modelDirectory(model.modelId);
    directory.create({ intermediates: true, idempotent: true });
    const target = new File(directory, await fileName(conversationId));

    const start = Date.now();
    await withPlainFile(async (plain) => {
      const tokenCount = await context.saveSession(nativePath(plain));
      const header: CacheHeader = {
        ...expectedHeader(model),
        tokenCount,
        cut,
      };
      await fileVault!.encryptFile(
        nativePath(plain),
        nativePath(target),
        JSON.stringify(header),
      );
    });
    deleteLeastRecentlyUsed();
    aiInfo("CACHE:saved", `ms=${Date.now() - start}`);
    return true;
  } catch (error) {
    aiWarn("CACHE:save-failed", (error as Error)?.message);
    return false;
  }
}

/**
 * Loads the saved cache into the context. Without a file the context keeps
 * what it has; an unusable file is deleted and leaves the context empty.
 */
export async function restore(
  context: LlamaContext,
  conversationId: string,
  model: CacheModel,
  nCtx: number,
): Promise<SavedCache | null> {
  if (!fileVault) return null;
  let source: File | null = null;
  try {
    source = new File(
      modelDirectory(model.modelId),
      await fileName(conversationId),
    );
    if (!source.exists) return null;

    const header: CacheHeader = JSON.parse(
      await fileVault.readFileHeader(nativePath(source)),
    );
    const isCompatible = Object.entries(expectedHeader(model)).every(
      ([key, value]) => header[key as keyof CacheHeader] === value,
    );
    if (!isCompatible || header.tokenCount > nCtx) {
      throw new Error("Saved with another model or configuration");
    }

    const start = Date.now();
    await withPlainFile(async (plain) => {
      await fileVault!.decryptFile(nativePath(source!), nativePath(plain));
      const { tokens_loaded } = await context.loadSession(nativePath(plain));
      if (tokens_loaded !== header.tokenCount) {
        throw new Error(`Loaded ${tokens_loaded} of ${header.tokenCount}`);
      }
    });
    aiInfo("CACHE:restored", `tokens=${header.tokenCount}`, {
      ms: Date.now() - start,
    });
    return { tokenCount: header.tokenCount, cut: header.cut };
  } catch (error) {
    aiWarn("CACHE:restore-failed", (error as Error)?.message);
    if (source?.exists) source.delete();
    await context.clearCache();
    return null;
  }
}

export async function removeConversation(conversationId: string) {
  const name = await fileName(conversationId);
  for (const file of savedFiles()) {
    if (file.name === name) file.delete();
  }
}

export function removeModel(modelId: string): void {
  const directory = modelDirectory(modelId);
  if (directory.exists) directory.delete();
}
