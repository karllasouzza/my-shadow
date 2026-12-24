import { afterEach, describe, expect, it, mock } from "bun:test";
import {
  buildContextConfig,
  InsufficientMemoryError,
  kvValuesPerToken,
  pickThreads,
} from "@/shared/ai/text-generation/config";
import type { Device } from "@/shared/device";

const MB = 1024 ** 2;
const GB = 1024 ** 3;

/** Values from the header of Qwen_Qwen3-0.6B-Q4_K_M.gguf. */
const qwen3 = {
  "general.architecture": "qwen3",
  "qwen3.block_count": "28",
  "qwen3.context_length": "40960",
  "qwen3.embedding_length": "1024",
  "qwen3.attention.head_count": "16",
  "qwen3.attention.head_count_kv": "8",
  "qwen3.attention.key_length": "128",
  "qwen3.attention.value_length": "128",
};
const KV_TOKEN = 60_928;
const FILE = 484_220_320;
const RESERVE = 512 * MB;

const phone: Device = {
  usableMemory: 6.4 * GB,
  availableMemory: 1.8 * GB,
  cpuFrequencies: [
    1804800, 1804800, 1804800, 1804800, 1804800, 1804800, 2208000, 2208000,
  ],
  hasGPU: false,
  isIOS: false,
};
const plan = (
  device: Partial<Device>,
  file = FILE,
  metadata: Record<string, unknown> = qwen3,
) => buildContextConfig({ ...phone, ...device }, file, metadata);

describe("config", () => {
  it("usa os núcleos acima da menor frequência", () => {
    expect(pickThreads(phone.cpuFrequencies)).toBe(2);
    expect(pickThreads([1, 1, 1, 1, 2, 2, 2, 3])).toBe(4);
    expect(pickThreads([1, 1, 1, 1, 1, 1, 1, 3])).toBe(2);
  });

  it("usa 4 threads sem frequências distintas", () => {
    expect(pickThreads([])).toBe(4);
    expect(pickThreads([5, 5, 5, 5, 5, 5, 5, 5])).toBe(4);
    expect(pickThreads([5, 5])).toBe(2);
  });

  it("calcula o KV pelos metadados", () => {
    expect((kvValuesPerToken(qwen3)! * 34) / 32).toBe(KV_TOKEN);
    // without explicit sizes, each head gets an equal part of the embedding
    expect(
      kvValuesPerToken({
        "general.architecture": "llama",
        "llama.block_count": 22,
        "llama.embedding_length": 2048,
        "llama.attention.head_count": 32,
        "llama.attention.head_count_kv": 4,
      }),
    ).toBe(22 * 4 * 128);
    expect(kvValuesPerToken({})).toBeNull();
  });

  const repackLimit = FILE * 1.5 + KV_TOKEN * 1024 + RESERVE;

  it("liga a reorganização no limite", () => {
    const config = plan({ availableMemory: repackLimit });
    expect(config.no_extra_bufts).toBe(false);
    expect(config.n_ctx).toBe(1024);
  });

  it("desliga a reorganização abaixo do limite", () => {
    const config = plan({ availableMemory: repackLimit - 1 });
    expect(config.no_extra_bufts).toBe(true);
    // the copy it no longer makes becomes context
    expect(config.n_ctx).toBeGreaterThan(1024);
  });

  it("escolhe o maior contexto que cabe", () => {
    const F16_TOKEN = 28 * 8 * 2 * 128 * 2;
    const withRoomFor = (tokens: number) =>
      plan({ availableMemory: FILE * 1.5 + RESERVE + F16_TOKEN * tokens });
    expect(withRoomFor(2048)).toMatchObject({
      n_ctx: 2048,
      cache_type_k: "f16",
      cache_type_v: "f16",
    });
    expect(withRoomFor(2047).n_ctx).toBe(1792);
    // 256 MB, or a fifth of what is left when that is more
    expect(withRoomFor(5 * 2340).n_ctx).toBe(2304);
    expect(withRoomFor(5 * 4095).n_ctx).toBe(3840);
    expect(withRoomFor(5 * 4096).n_ctx).toBe(4096);
    expect(withRoomFor(50_000).n_ctx).toBe(4096);
    const tiny = { ...qwen3, "qwen3.context_length": "2048" };
    expect(plan({ availableMemory: 6 * GB }, FILE, tiny).n_ctx).toBe(2048);
  });

  it("usa q8_0 quando f16 não cabe", () => {
    const limit = FILE + RESERVE + 28 * 8 * 2 * 128 * 2 * 1024;
    expect(plan({ availableMemory: limit }).cache_type_k).toBe("f16");
    expect(plan({ availableMemory: limit - 1 }).cache_type_k).toBe("q8_0");
  });

  it("usa q4_0 quando q8_0 não cabe", () => {
    const limit = FILE + RESERVE + KV_TOKEN * 1024;
    expect(plan({ availableMemory: limit })).toMatchObject({
      n_ctx: 1024,
      cache_type_k: "q8_0",
      cache_type_v: "q8_0",
    });
    expect(plan({ availableMemory: limit - 1 })).toMatchObject({
      n_ctx: 1024,
      cache_type_k: "q4_0",
      cache_type_v: "q4_0",
    });
  });

  it("não mapeia o arquivo quando os pesos são copiados", () => {
    expect(plan({ availableMemory: 6 * GB }).use_mmap).toBe(false);
    expect(plan({ availableMemory: null }).use_mmap).toBe(true);
  });

  it("lê em blocos de 64 tokens na CPU", () => {
    expect(plan({})).toMatchObject({ n_batch: 64, n_ubatch: 64 });
  });

  it("recusa modelo grande demais", () => {
    const limit = (phone.usableMemory * 0.75) / 1.5;
    expect(() => plan({}, limit)).not.toThrow();
    expect(() => plan({}, limit + 1)).toThrow(InsufficientMemoryError);
  });

  it("usa valores seguros sem leitura de memória", () => {
    expect(plan({ availableMemory: null })).toMatchObject({
      n_ctx: 1024,
      no_extra_bufts: true,
    });
  });
});

describe("config", () => {
  let native: { memory: number | null; devices: { deviceName: string }[] };
  mock.module("@/modules/ai-native", () => ({
    getAvailableMemory: () => native.memory,
    getCpuMaxFrequencies: () => [1, 2],
  }));
  mock.module("llama.rn", () => ({
    getBackendDevicesInfo: async () => native.devices,
  }));
  mock.module("react-native", () => ({ Platform: { OS: "android" } }));
  mock.module("react-native-device-info", () => ({
    default: {
      getTotalMemory: async () => 8 * GB,
      getUsedMemory: async () => 1,
    },
  }));
  afterEach(() => mock.restore());

  it("usa a memória disponível do sistema", async () => {
    const { readDevice } = await import("@/shared/device");
    native = { memory: 1_857_568 * 1024, devices: [] };
    expect((await readDevice()).availableMemory).toBe(1_857_568 * 1024);
  });

  it("usa GPU só com OpenCL carregado", async () => {
    const { readDevice } = await import("@/shared/device");
    native = { memory: GB, devices: [{ deviceName: "CPU" }] };
    const without = await readDevice();
    expect(plan(without).n_gpu_layers).toBe(0);
    native.devices.push({ deviceName: "GPUOpenCL" });
    const withGpu = await readDevice();
    expect(plan(withGpu).n_gpu_layers).toBe(99);
  });
});
