import { sha256OfFile } from "@/modules/ai-native";
import { aiError, aiInfo } from "@/shared/ai/log";
import { fail, ok, type Result } from "@/shared/utils/app-error";
import { Directory, File, Paths } from "expo-file-system";
import { downloadFile } from "./downloads";

/** Each one is a folder on the phone. */
type Part = "listening" | "listening-compact" | "speaking";

interface VoiceFile {
  part: Part;
  name: string;
  sizeBytes: number;
  sha256: string;
}

const MIN_FREE_BYTES = 1024 ** 3;

// The revisions are fixed, because newer ones have other files
const SOURCES: Record<Part, string> = {
  listening:
    "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/2bda32ec70b097a55adaa07d9a7173915b43cc78",
  "listening-compact":
    "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-transducer-stt_pt_fastconformer_hybrid_large_pc-int8/resolve/8f00b3b3689a0899c9a0fb84aaf28a534e104432",
  speaking:
    "https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4",
};

export const VOICE_PACK_FILES: readonly VoiceFile[] = [
  {
    part: "listening",
    name: "encoder.int8.onnx",
    sizeBytes: 652184281,
    sha256: "acfc2b4456377e15d04f0243af540b7fe7c992f8d898d751cf134c3a55fd2247",
  },
  {
    part: "listening",
    name: "decoder.int8.onnx",
    sizeBytes: 11845275,
    sha256: "179e50c43d1a9de79c8a24149a2f9bac6eb5981823f2a2ed88d655b24248db4e",
  },
  {
    part: "listening",
    name: "joiner.int8.onnx",
    sizeBytes: 6355277,
    sha256: "3164c13fc2821009440d20fcb5fdc78bff28b4db2f8d0f0b329101719c0948b3",
  },
  {
    part: "listening",
    name: "tokens.txt",
    sizeBytes: 93939,
    sha256: "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d",
  },
  {
    part: "speaking",
    name: "duration_predictor.int8.onnx",
    sizeBytes: 3700147,
    sha256: "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db",
  },
  {
    part: "speaking",
    name: "text_encoder.int8.onnx",
    sizeBytes: 36416150,
    sha256: "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff",
  },
  {
    part: "speaking",
    name: "vector_estimator.int8.onnx",
    sizeBytes: 78400833,
    sha256: "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd",
  },
  {
    part: "speaking",
    name: "vocoder.int8.onnx",
    sizeBytes: 25991073,
    sha256: "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152",
  },
  {
    part: "speaking",
    name: "tts.json",
    sizeBytes: 8253,
    sha256: "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09",
  },
  {
    part: "speaking",
    name: "unicode_indexer.bin",
    sizeBytes: 262144,
    sha256: "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30",
  },
  {
    part: "speaking",
    name: "voice.bin",
    sizeBytes: 517168,
    sha256: "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8",
  },
];

/** A smaller model, only for Portuguese, that listens in place of the pack's. */
const COMPACT_LISTENING_FILES: readonly VoiceFile[] = [
  {
    part: "listening-compact",
    name: "encoder.int8.onnx",
    sizeBytes: 131201478,
    sha256: "6765b0fbe07f9912b8cc6d330c6cf6a7f98473b08df4d6054c43295da9b48d69",
  },
  {
    part: "listening-compact",
    name: "decoder.int8.onnx",
    sizeBytes: 3382423,
    sha256: "cbb4384f315043caec22a44e76739cd727a24ff61e0045f9cacf42e4f5e937f6",
  },
  {
    part: "listening-compact",
    name: "joiner.int8.onnx",
    sizeBytes: 831155,
    sha256: "51cc441a2289bf281850106ebdc2d5226caa459fde1510f6f936cc94198369b5",
  },
  {
    part: "listening-compact",
    name: "tokens.txt",
    sizeBytes: 795,
    sha256: "c79cd022b6b04e090901e1acce380ad9476bb6a3694112199b835256bb079b9b",
  },
];

export const VOICE_PACK_BYTES = totalBytes(VOICE_PACK_FILES);
export const COMPACT_LISTENING_BYTES = totalBytes(COMPACT_LISTENING_FILES);

function totalBytes(files: readonly VoiceFile[]): number {
  return files.reduce((sum, file) => sum + file.sizeBytes, 0);
}

const root = () => new Directory(Paths.document, "voice");
const directoryOf = (part: Part) => new Directory(root(), part);

/** A file has its final name only after its content was checked. */
const isReady = ({ part, name }: VoiceFile) =>
  new File(directoryOf(part), name).exists;

const nativePath = (uri: string) =>
  decodeURI(uri.replace("file://", "")).replace(/\/$/, "");

/** Where the native side reads the models from. */
export function getVoicePath(part: Part): string {
  return nativePath(directoryOf(part).uri);
}

/** Returns null when no listening model was downloaded. */
export function getListeningModel(): {
  path: string;
  isCompact: boolean;
} | null {
  const isCompact = isCompactListeningDownloaded();
  if (!isCompact && !isVoicePackDownloaded()) return null;
  return {
    path: getVoicePath(isCompact ? "listening-compact" : "listening"),
    isCompact,
  };
}

export function isCompactListeningDownloaded(): boolean {
  return COMPACT_LISTENING_FILES.every(isReady);
}

export function isVoicePackDownloaded(): boolean {
  return VOICE_PACK_FILES.every(isReady);
}

type OnProgress = (percent: number) => void;

const activeDownloads = new Map<readonly VoiceFile[], Promise<Result<void>>>();

/** Gets listening and speaking together. Progress goes from 0 to 100. */
export const downloadVoicePack = (onProgress?: OnProgress) =>
  download(VOICE_PACK_FILES, onProgress);

export const downloadCompactListening = (onProgress?: OnProgress) =>
  download(COMPACT_LISTENING_FILES, onProgress);

function download(
  files: readonly VoiceFile[],
  onProgress?: OnProgress,
): Promise<Result<void>> {
  const active =
    activeDownloads.get(files) ??
    downloadMissing(files, onProgress).finally(() =>
      activeDownloads.delete(files),
    );
  activeDownloads.set(files, active);
  return active;
}

async function downloadMissing(
  files: readonly VoiceFile[],
  onProgress?: OnProgress,
): Promise<Result<void>> {
  const missing = files.filter((file) => !isReady(file));
  const missingBytes = totalBytes(missing);
  const lackingBytes = missingBytes + MIN_FREE_BYTES - Paths.availableDiskSpace;
  if (missing.length > 0 && lackingBytes > 0) {
    const megabytes = Math.ceil(lackingBytes / 1024 ** 2);
    return fail(
      "STORAGE_ERROR",
      `Falta espaço no celular. Libere ${megabytes} MB e tente de novo.`,
    );
  }

  const allBytes = totalBytes(files);
  let doneBytes = allBytes - missingBytes;
  const report = (bytes: number) =>
    onProgress?.(Math.floor((bytes / allBytes) * 100));
  report(doneBytes);

  for (const file of missing) {
    const result = await getFile(file, (bytes) =>
      report(doneBytes + Math.min(bytes, file.sizeBytes)),
    );
    if (!result.success) return result;
    doneBytes += file.sizeBytes;
    report(doneBytes);
  }
  return ok(undefined);
}

async function getFile(
  { part, name, sha256 }: VoiceFile,
  onBytes: (bytes: number) => void,
): Promise<Result<void>> {
  const directory = directoryOf(part);
  const partial = new File(directory, `${name}.partial`);
  try {
    directory.create({ intermediates: true, idempotent: true });
    await downloadFile(`${SOURCES[part]}/${name}`, partial.uri, onBytes);

    if ((await sha256OfFile(nativePath(partial.uri))) !== sha256) {
      partial.delete();
      aiError("VOICE_PACK:wrong-file", name);
      return fail("STORAGE_ERROR", "O download veio com erro. Tente de novo.");
    }
    partial.move(new File(directory, name));
    aiInfo("VOICE_PACK:file-ready", name);
    return ok(undefined);
  } catch (error) {
    if (partial.exists) partial.delete();
    aiError("VOICE_PACK:download-failed", (error as Error)?.message);
    return fail(
      "NETWORK_ERROR",
      "Falha ao baixar a voz. Verifique sua conexão.",
      error,
    );
  }
}

function remove(part: Part): void {
  if (directoryOf(part).exists) directoryOf(part).delete();
}

export function removeVoicePack(): void {
  remove("listening");
  remove("speaking");
}

export const removeCompactListening = () => remove("listening-compact");
