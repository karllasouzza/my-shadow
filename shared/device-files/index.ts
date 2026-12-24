import { requireOptionalNativeModule } from "expo";
import { AppState } from "react-native";
import type { DeviceFile, FileSource, FileText } from "./types";

/** modules/device-files. It only exists on Android. */
interface DeviceFilesNative {
  isSupported: boolean;
  hasAccess(): boolean;
  openAccessSettings(): Promise<void>;
  list(): Promise<DeviceFile[]>;
  readText(id: string, maxChars: number, maxMs: number): Promise<FileText>;
}

const native = requireOptionalNativeModule<DeviceFilesNative>("DeviceFiles");

/** Null on iPhone and before Android 11. */
const supported = native?.isSupported ? native : null;

export const deviceFiles: FileSource | null = supported;

export const hasFileAccess = (): boolean => supported?.hasAccess() ?? false;

/**
 * Opens the Android settings, the only place where this access can be turned on
 * or off. Resolves when the person comes back, with what they left there.
 */
export async function openFileAccessSettings(): Promise<boolean> {
  if (!supported) return false;
  let stopWaiting = () => {};
  const back = new Promise<void>((resolve) => {
    let left = false;
    const subscription = AppState.addEventListener("change", (status) => {
      if (status !== "active") left = true;
      else if (left) resolve();
    });
    stopWaiting = () => subscription.remove();
  });
  try {
    await supported.openAccessSettings();
    await back;
  } finally {
    stopWaiting();
  }
  return hasFileAccess();
}
