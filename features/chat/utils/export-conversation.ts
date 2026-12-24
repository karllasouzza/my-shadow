import chatState$ from "@/database/chat";
import { saveTextFile } from "@/shared/save-file";
import { toast } from "sonner-native";
import { conversationFileName, conversationText } from "./conversation-text";

export const canExportConversations = saveTextFile !== null;

/** Lets the person choose where to keep a readable copy of the conversation. */
export async function exportConversation(id: string): Promise<void> {
  const conversation = chatState$.conversations.peek()?.[id];
  if (!conversation || !saveTextFile) return;
  try {
    const saved = await saveTextFile(
      conversationFileName(conversation.title),
      conversationText(conversation),
    );
    if (saved) toast.success("Conversa exportada.");
  } catch (error) {
    console.error("[chat] Could not export the conversation:", error);
    toast.error("Não consegui salvar o arquivo. Tente em outro lugar.");
  }
}
