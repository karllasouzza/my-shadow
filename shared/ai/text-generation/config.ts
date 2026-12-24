import type { Device } from "@/shared/device";
import type { ContextConfig } from "./types";

const GB = 1024 ** 3;

/** Flash attention overhead may exceed its benefits below this file size. */
const FLASH_ATTENTION_MIN_BYTES = 500_000_000;

/** Left free for the rest of the app and for compute buffers. */
const MEMORY_RESERVE = 512 * 1024 ** 2;
/** Repacked weights are a copy in RAM of part of the file. */
const REPACK_FACTOR = 1.5;

const MIN_CTX = 1024;
const MAX_CTX = 4096;
const CTX_STEP = 256;

/** ggml stores blocks of 32 values: 34 bytes in q8_0 and 18 in q4_0. */
const BYTES_PER_VALUE = { q8_0: 34 / 32, q4_0: 18 / 32 };

export type ModelMetadata = Record<string, unknown>;

export class InsufficientMemoryError extends Error {
  constructor(requiredGB: number, availableGB: number) {
    super(
      `Modelo precisa de ~${requiredGB.toFixed(1)}GB. Disponível: ${availableGB.toFixed(1)}GB.`,
    );
    this.name = "InsufficientMemoryError";
  }
}

/**
 * Slower cores hold back the faster ones, which wait for them at every step,
 * so only the cores above the lowest frequency are used.
 */
export function pickThreads(cpuFrequencies: readonly number[]): number {
  const slowest = Math.min(...cpuFrequencies);
  const fastCores = cpuFrequencies.filter((f) => f > slowest).length;
  if (fastCores > 0) return Math.max(2, fastCores);
  return Math.min(4, cpuFrequencies.length || 4);
}

/** Null when the GGUF file does not describe its attention layers. */
export function kvValuesPerToken(metadata: ModelMetadata): number | null {
  const read = (key: string) =>
    Number(metadata[`${metadata["general.architecture"]}.${key}`]);

  const heads = read("attention.head_count");
  const headSize = read("embedding_length") / heads;
  const values =
    read("block_count") *
    (read("attention.head_count_kv") || heads) *
    ((read("attention.key_length") || headSize) +
      (read("attention.value_length") || headSize));

  return values > 0 && Number.isFinite(values) ? values : null;
}

export function validateContextConfig(config: ContextConfig): boolean {
  const isPositive = (value: number | undefined) =>
    value !== undefined && Number.isFinite(value) && value > 0;

  return (
    isPositive(config.n_ctx) &&
    isPositive(config.n_batch) &&
    isPositive(config.n_ubatch) &&
    isPositive(config.n_threads) &&
    config.n_gpu_layers !== undefined &&
    config.n_gpu_layers >= 0
  );
}

function planMemory(
  available: number | null,
  fileSizeBytes: number,
  metadata: ModelMetadata,
): Pick<ContextConfig, "n_ctx" | "no_extra_bufts" | "cache_type_k"> {
  const values = kvValuesPerToken(metadata);
  if (available === null || values === null) {
    return { n_ctx: MIN_CTX, no_extra_bufts: true, cache_type_k: "q8_0" };
  }

  const bytesPerToken = values * BYTES_PER_VALUE.q8_0;
  const free = available - MEMORY_RESERVE;
  const repack =
    free >= fileSizeBytes * REPACK_FACTOR + bytesPerToken * MIN_CTX;
  const forCache = free - fileSizeBytes * (repack ? REPACK_FACTOR : 1);

  const trained = Number(
    metadata[`${metadata["general.architecture"]}.context_length`],
  );
  const fits = Math.min(
    Math.floor(forCache / bytesPerToken),
    MAX_CTX,
    trained || MAX_CTX,
  );

  return {
    n_ctx: Math.max(MIN_CTX, Math.floor(fits / CTX_STEP) * CTX_STEP),
    no_extra_bufts: !repack,
    cache_type_k: forCache < bytesPerToken * MIN_CTX ? "q4_0" : "q8_0",
  };
}

export function buildContextConfig(
  device: Device,
  fileSizeBytes: number,
  metadata: ModelMetadata,
): ContextConfig {
  const required = fileSizeBytes * 1.5;
  if (required > device.usableMemory * 0.75) {
    throw new InsufficientMemoryError(required / GB, device.usableMemory / GB);
  }

  const memory = planMemory(device.availableMemory, fileSizeBytes, metadata);

  return {
    ...memory,
    cache_type_v: memory.cache_type_k,
    n_batch: device.hasGPU ? 512 : 256,
    n_ubatch: device.hasGPU ? 256 : 128,
    n_threads: pickThreads(device.cpuFrequencies),
    n_gpu_layers: device.hasGPU ? 99 : 0,
    flash_attn: device.hasGPU && fileSizeBytes > FLASH_ATTENTION_MIN_BYTES,
    flash_attn_type: "auto",
    use_mlock: device.isIOS,
    use_mmap: true,
    // Past the limit the engine trims whole turns instead (context-window.ts)
    ctx_shift: false,
    n_parallel: 1,
  };
}
