import { requireOptionalNativeModule } from "expo";

/** modules/save-file. It only exists on Android. */
interface SaveFileNative {
  /** Opens the system's "save as" screen. False when the person gave up. */
  saveText(name: string, text: string): Promise<boolean>;
}

const native = requireOptionalNativeModule<SaveFileNative>("SaveFile");

/** Null on iPhone. */
export const saveTextFile = native
  ? (name: string, text: string) => native.saveText(name, text)
  : null;
