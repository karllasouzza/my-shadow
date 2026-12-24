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

/**
 * Some Android launchers close the app when its icon changes, so there it
 * waits until the person leaves the app. An iPhone only allows the change with
 * the app open, so there it happens when the choice is saved.
 */
export function updateAppIconOnLeaving(): () => void {
  if (Platform.OS !== "android") return () => {};
  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "background") void updateAppIcon();
  });
  return () => subscription.remove();
}
