import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { VoiceInputStatus } from "@/features/chat/view-model/hooks/useVoiceInput";
import { cn } from "@/lib/utils";
import { Mic } from "lucide-react-native";

const ACCESSIBILITY_LABELS: Record<VoiceInputStatus, string> = {
  idle: "Gravar mensagem de voz",
  preparing: "Preparando o microfone",
  recording: "Parar gravação",
  processing: "Processando gravação",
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
  const isDisabled = status === "processing" || status === "preparing";
  const isRecording = status === "recording";

  return (
    <Button
      onPress={onTap}
      disabled={isDisabled}
      accessibilityLabel={ACCESSIBILITY_LABELS[status]}
      variant={isRecording ? "destructive" : "default"}
      size="icon"
      className={cn(
        !isRecording && "bg-eye active:bg-eye/80",
        isCancelPreview && "opacity-50",
      )}
    >
      <Icon
        as={Mic}
        size={22}
        className={isRecording ? "text-destructive-foreground" : "text-eye-foreground"}
      />
    </Button>
  );
}
