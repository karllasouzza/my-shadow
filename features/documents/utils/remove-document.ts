import chatState$ from "@/database/chat";
import { getTextEngine } from "@/shared/ai/text-generation";
import { deleteDocument } from "@/shared/documents";

/** Any conversation may have read it, and the cache keeps what was read. */
export function removeDocument(id: string): void {
  deleteDocument(id);
  const engine = getTextEngine();
  for (const conversationId of Object.keys(
    chatState$.conversations.peek() ?? {},
  )) {
    void engine.forgetConversation(conversationId);
  }
}
