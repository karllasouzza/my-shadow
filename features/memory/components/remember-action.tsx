import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { ChatMessage } from "@/database/chat/types";
import { getMemoryStatus, listMemories, remember } from "@/shared/memory";
import { useValue } from "@legendapp/state/react";
import { Bookmark, BookmarkCheck } from "lucide-react-native";
import { useState } from "react";
import { toast } from "sonner-native";
import { openMemory } from "../navigation";
import { savedMessage } from "../utils/memory-labels";
import { MemorySheet } from "./memory-sheet";

interface RememberActionProps {
  message: ChatMessage;
  conversationId: string;
}

/** Under each message the person wrote: saves it, or shows it is saved. */
export function RememberAction({
  message,
  conversationId,
}: RememberActionProps) {
  const [isEditing, setIsEditing] = useState(false);
  const status = useValue(getMemoryStatus);
  const memoryId = useValue(
    () => listMemories().find((memory) => memory.messageId === message.id)?.id,
  );

  if (!memoryId && status !== "on") return null;

  const save = (text: string) => {
    const result = remember({
      text,
      quote: message.content,
      conversationId,
      messageId: message.id,
      saidAt: message.createdAt,
    });
    if (result.ok) toast.success(savedMessage(result));
    return result;
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="px-2"
        onPress={() => (memoryId ? openMemory(memoryId) : setIsEditing(true))}
        accessibilityHint={memoryId ? "Abre a lembrança" : undefined}
      >
        <Icon
          as={memoryId ? BookmarkCheck : Bookmark}
          className="size-4 text-muted-foreground"
        />
        <Text className="text-sm font-normal text-muted-foreground">
          {memoryId ? "Guardada" : "Lembrar disto"}
        </Text>
      </Button>
      <MemorySheet
        open={isEditing}
        title="Lembrar disto"
        initialText={message.content}
        onSave={save}
        onClose={() => setIsEditing(false)}
      />
    </>
  );
}
