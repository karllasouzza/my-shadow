/**
 * Preload do `bun test` (ver bunfig.toml).
 *
 * Só os módulos nativos são simulados, e só aqui. `mock.module` do Bun vale para
 * o processo inteiro; `bun run test` usa --isolate para que a simulação feita
 * em um arquivo não afete os outros.
 */
import { mock } from "bun:test";
import * as fileSystem from "./helpers/file-system";
import { native } from "./helpers/native";

mock.module("react-native", () => ({
  Platform: {
    get OS() {
      return native.device.os;
    },
  },
  NativeModules: {},
  NativeEventEmitter: class {},
  TurboModuleRegistry: { get: () => null },
}));

mock.module("react-native-device-info", () => ({
  default: {
    getTotalMemory: async () => native.device.totalMemory,
    getUsedMemory: async () => native.device.usedMemory,
    supportedAbis: async () => ["arm64-v8a"],
    getDeviceId: () => "iPhone15,2",
    getBrand: async () => native.device.brand,
    getModel: async () => native.device.model,
    getSystemVersion: async () => "14",
  },
}));

mock.module("expo-file-system/legacy", () => native.fileSystem);

mock.module("expo-file-system", () => fileSystem);

// The modules of the app that exist only on the phone
mock.module("expo", () => ({
  requireOptionalNativeModule: (name: string) =>
    name === "AiNative"
      ? {
          getAvailableMemory: () =>
            native.device.totalMemory - native.device.usedMemory,
          getCpuMaxFrequencies: () => [],
        }
      : null,
}));

mock.module("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: async (_: string, text: string) =>
    new Bun.CryptoHasher("sha256").update(text).digest("hex"),
  getRandomBytes: (size: number) =>
    crypto.getRandomValues(new Uint8Array(size)),
}));

const secureItems = new Map<string, string>();
mock.module("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  getItem: (key: string) => secureItems.get(key) ?? null,
  setItem: (key: string, value: string) => void secureItems.set(key, value),
}));

mock.module("llama.rn", () => ({
  BuildInfo: { number: "1", commit: "a" },
  getBackendDevicesInfo: async () => [],
  initLlama: native.llama.initLlama,
  // Header of a small model, which decides how much context fits
  loadLlamaModelInfo: async () => ({
    "general.architecture": "qwen3",
    "qwen3.block_count": "28",
    "qwen3.context_length": "40960",
    "qwen3.embedding_length": "1024",
    "qwen3.attention.head_count": "16",
    "qwen3.attention.head_count_kv": "8",
    "qwen3.attention.key_length": "128",
    "qwen3.attention.value_length": "128",
  }),
}));

mock.module("whisper.rn", () => ({ initWhisper: native.whisper.initWhisper }));

mock.module("react-native-mmkv", () => ({
  createMMKV: (config?: { encryptionKey?: string }) => {
    const data = new Map<string, string>();
    return {
      isEncrypted: config?.encryptionKey !== undefined,
      contains: (key: string) => data.has(key),
      trim: () => {},
      set: (key: string, value: string) => void data.set(key, value),
      getString: (key: string) => data.get(key),
      getAllKeys: () => [...data.keys()],
      remove: (key: string) => data.delete(key),
      delete: (key: string) => data.delete(key),
    };
  },
}));

mock.module("react-native-get-random-values", () => ({}));

mock.module("sonner-native", () => ({
  toast: { success: () => {}, error: () => {} },
}));
