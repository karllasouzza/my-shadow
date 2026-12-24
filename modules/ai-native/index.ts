import { requireOptionalNativeModule } from "expo";

interface AiNativeModule {
  getAvailableMemory(): number | null;
  getCpuMaxFrequencies(): number[];
  encryptFile(source: string, target: string, header: string): Promise<void>;
  decryptFile(source: string, target: string): Promise<string>;
  readFileHeader(source: string): Promise<string>;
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

/**
 * Encrypts whole files with a key kept in the Android Keystore. Paths have no
 * `file://`. Null where the module does not exist, such as iOS.
 */
export const fileVault: Pick<
  AiNativeModule,
  "encryptFile" | "decryptFile" | "readFileHeader"
> | null = native;
