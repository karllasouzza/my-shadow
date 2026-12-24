import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { VoiceInputStatus } from "@/features/chat/view-model/hooks/useVoiceInput";
import { cn } from "@/lib/utils";
import { Mic, Square } from "lucide-react-native";
import { ActivityIndicator } from "react-native";

const ACCESSIBILITY_LABELS: Record<VoiceInputStatus, string> = {
  idle: "Gravar mensagem de voz",
  preparing: "Preparando a escuta",
  recording: "Terminar gravação",
  processing: "Entendendo a gravação",
};

interface VoiceInputButtonProps {
  status: VoiceInputStatus;
  isCancelPreview: boolean;
  onTap: () => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function VoiceInputButton({
  status,
  isCancelPreview,
  onTap,
}: VoiceInputButtonProps) {
  const isBusy = status === "preparing" || status === "processing";
  const isRecording = status === "recording";

  return (
    <Button
      onPress={onTap}
      disabled={isBusy}
      accessibilityLabel={ACCESSIBILITY_LABELS[status]}
      variant={isRecording ? "destructive" : "ghost"}
      size="icon"
      className={cn(isCancelPreview && "opacity-50")}
    >
      {isBusy ? (
        <ActivityIndicator size="small" />
      ) : isRecording ? (
        <Icon as={Square} className="size-5 text-destructive-foreground" />
      ) : (
        <Icon as={Mic} size={22} className="text-foreground" />
      )}
    </Button>
  );
}
