import { requireOptionalNativeModule } from "expo";

interface AiNativeModule {
  getAvailableMemory(): number | null;
  getCpuMaxFrequencies(): number[];
}

/** Null on iOS, on the web and in tests, where the module does not exist. */
const native = requireOptionalNativeModule<AiNativeModule>("AiNative");

/** Memory available to the app in bytes, or null when it cannot be read. */
export function getAvailableMemory(): number | null {
  return native?.getAvailableMemory() ?? null;
}

/** Maximum frequency of each CPU core in kHz; empty when it cannot be read. */
export function getCpuMaxFrequencies(): number[] {
  return native?.getCpuMaxFrequencies() ?? [];
}
