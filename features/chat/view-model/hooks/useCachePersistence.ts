import { getTextEngine } from "@/shared/ai/text-generation";
import { useEffect } from "react";
import { AppState } from "react-native";

/** Android may close the app at any moment after it leaves the screen. */
export function useCachePersistence() {
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") void getTextEngine().persistCache();
    });
    return () => subscription.remove();
  }, []);
}
