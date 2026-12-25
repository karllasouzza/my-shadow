import { nativeVoiceCall, type VoiceCallAction } from "@/modules/voice-call";
import { getCat } from "@/shared/profile";
import { useSyncExternalStore } from "react";
import { AppRegistry, PermissionsAndroid, Platform } from "react-native";

/** The same name is in VoiceCallService.kt. */
const TASK = "VoiceCall";
/** The first Android that asks before showing notices. */
const ASKS_FOR_NOTICES = 33;

export interface LiveCall {
  setPaused: (isPaused: boolean) => void;
  end: () => void;
}

/** Resolves when the call in progress ends. */
let ended: Promise<void> | null = null;

/**
 * With no task running, Android stops the timers of the app when it goes out of
 * sight, and the conversation with them. This one lasts as long as the call.
 */
export function registerLiveCall(): void {
  if (Platform.OS !== "android") return;
  AppRegistry.registerHeadlessTask(TASK, () => async () => {
    await ended;
  });
}

/** Refusing hides the buttons outside the app, but the call goes on. */
async function askForNotices(): Promise<void> {
  if (Number(Platform.Version) < ASKS_FOR_NOTICES) return;
  await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
  ).catch(() => {});
}

/**
 * Lets the conversation go on with the app out of sight or the phone locked.
 * Call it with the app on the screen and the microphone allowed. Null where it
 * is not possible.
 */
export async function keepCallAlive(
  onAction: (action: VoiceCallAction) => void,
): Promise<LiveCall | null> {
  const native = nativeVoiceCall;
  if (!native) return null;
  await askForNotices();
  let finish = () => {};
  const lasting = new Promise<void>((resolve) => (finish = resolve));
  ended = lasting;
  const pressed = native.addListener("onAction", ({ action }) =>
    onAction(action),
  );
  const end = () => {
    if (ended === lasting) ended = null;
    pressed.remove();
    finish();
    native.stop();
  };
  try {
    native.start(`Conversando com ${getCat().the}`);
  } catch (error) {
    console.warn("[voice] The call stays on the screen only:", error);
    end();
    return null;
  }
  return { setPaused: (isPaused) => native.setPaused(isPaused), end };
}

/**
 * Whether leaving the app makes it a small window with the cat. With null only
 * the notice stays outside.
 */
export function setCallWindow(shown: { isPaused: boolean } | null): void {
  if (shown) nativeVoiceCall?.showWindow(shown.isPaused);
  else nativeVoiceCall?.hideWindow();
}

let isWindowOpen = false;

function followWindow(onChange: () => void): () => void {
  const subscription = nativeVoiceCall?.addListener(
    "onWindowChange",
    ({ isOpen }) => {
      isWindowOpen = isOpen;
      onChange();
    },
  );
  return () => subscription?.remove();
}

/** The app is now the small window, over the other apps. */
export const useIsCallWindowOpen = (): boolean =>
  useSyncExternalStore(followWindow, () => isWindowOpen);

/** Whether the phone can keep the conversation outside the app. */
export const canLeaveApp = nativeVoiceCall !== null;
