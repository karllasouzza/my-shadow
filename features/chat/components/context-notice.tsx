import { Text } from "@/components/ui/text";

interface ContextNoticeProps {
  cutMessages: number;
}

/** Shown while the conversation is longer than the model can read. */
export function ContextNotice({ cutMessages }: ContextNoticeProps) {
  if (cutMessages === 0) return null;

  return (
    <Text className="text-muted-foreground text-xs text-center px-4 py-1">
      Mensagens mais antigas não estão sendo lidas pelo modelo
    </Text>
  );
}
