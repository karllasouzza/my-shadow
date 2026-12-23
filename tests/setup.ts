/**
 * Preload do `bun test` (ver bunfig.toml).
 *
 * Só os módulos nativos são simulados, e só aqui. `mock.module` do Bun vale para
 * o processo inteiro: simular um módulo do próprio app dentro de um teste
 * troca esse módulo para todos os outros arquivos de teste.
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
  },
}));

mock.module("expo-file-system/legacy", () => native.fileSystem);

mock.module("llama.rn", () => ({ initLlama: native.llama.initLlama }));

mock.module("react-native-mmkv", () => ({
  createMMKV: () => {
    const data = new Map<string, string>();
    return {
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
