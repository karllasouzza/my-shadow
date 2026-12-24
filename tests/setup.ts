/**
 * Preload do `bun test` (ver bunfig.toml).
 *
 * Só os módulos nativos são simulados, e só aqui. `mock.module` do Bun vale para
 * o processo inteiro; `bun run test` usa --isolate para que a simulação feita
 * em um arquivo não afete os outros.
 */
import { mock } from "bun:test";
import { native } from "./helpers/native";

mock.module("react-native", () => ({
  Platform: {
    get OS() {
      return native.device.os;
    },
  },
  NativeModules: {},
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

mock.module("llama.rn", () => ({ initLlama: native.llama.initLlama }));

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

mock.module("expo-secure-store", () => {
  const items = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
});

mock.module("expo-crypto", () => ({
  getRandomBytes: (count: number) =>
    crypto.getRandomValues(new Uint8Array(count)),
}));

mock.module("react-native-get-random-values", () => ({}));

mock.module("sonner-native", () => ({
  toast: { success: () => {}, error: () => {} },
}));
