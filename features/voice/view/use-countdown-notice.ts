import { useEffect } from "react";
import { AccessibilityInfo, AppState } from "react-native";

/** Tells screen readers once that the call is about to end, not each second. */
export function useCountdownNotice(endsIn: number | null): void {
  const isCounting = endsIn !== null;
  useEffect(() => {
    if (!isCounting || AppState.currentState !== "active") return;
    AccessibilityInfo.announceForAccessibility(
      "A conversa encerra em 10 segundos. Fale ou toque na tela para continuar.",
    );
  }, [isCounting]);
}
