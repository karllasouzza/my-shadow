import { requireOptionalNativeModule } from "expo";

export type VoiceCallAction = "pause" | "resume" | "end";

interface VoiceCallModule {
  /** Only works with the app on the screen and the microphone allowed. */
  start(title: string): void;
  setPaused(isPaused: boolean): void;
  stop(): void;
  /** From now on, leaving the app makes it a small window over the others. */
  showWindow(isPaused: boolean): void;
  hideWindow(): void;
  addListener(
    event: "onAction",
    listener: (pressed: { action: VoiceCallAction }) => void,
  ): { remove(): void };
  addListener(
    event: "onWindowChange",
    listener: (change: { isOpen: boolean }) => void,
  ): { remove(): void };
}

/** The notice of a call and the service behind it. Null outside Android. */
export const nativeVoiceCall =
  requireOptionalNativeModule<VoiceCallModule>("VoiceCall");
