import { setSplashLook } from "@/modules/cat-splash";
import { getVoiceCall } from "@/features/voice/view-model/voice-call";
import { capitalize, getCat } from "@/shared/profile";
import { DEFAULT_LOOK } from "@/shared/profile/looks";
import {
  getAppIconName,
  setAlternateAppIcon,
  supportsAlternateIcons,
} from "expo-alternate-app-icons";
import { AppState, Platform } from "react-native";

/** Gives the app the icon of the cat that was chosen. The names are in app.json. */
export async function updateAppIcon(): Promise<void> {
  if (!supportsAlternateIcons) return;
  const { look } = getCat();
  const icon = look === DEFAULT_LOOK ? null : capitalize(look);
  try {
    if (getAppIconName() !== icon) await setAlternateAppIcon(icon);
  } catch (error) {
    console.warn("[app-icon] Keeping the icon as it is:", error);
  }
}

/** The next time the app opens, the chosen cat is on the opening screen. */
export function updateSplash(): void {
  const { look } = getCat();
  try {
    setSplashLook(look === DEFAULT_LOOK ? null : look);
  } catch (error) {
    console.warn("[app-icon] Keeping the opening screen as it is:", error);
  }
}

/**
 * Some Android launchers close the app when its icon changes, so there it
 * waits until the person leaves the app. An iPhone only allows the change with
 * the app open, so there it happens when the choice is saved.
 */
export function updateAppIconOnLeaving(): () => void {
  if (Platform.OS !== "android") return () => {};
  updateSplash();
  const subscription = AppState.addEventListener("change", (state) => {
    // The change can close the app, and the conversation with it
    if (state === "background" && !getVoiceCall().isActive) {
      void updateAppIcon();
    }
  });
  return () => subscription.remove();
}
