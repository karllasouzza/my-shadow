import chatState$ from "@/database/chat";
import { getTextEngine } from "@/shared/ai/text-generation";
import { deleteDocument, deleteDocumentsFrom } from "@/shared/documents";

export function removeDocument(id: string): void {
  deleteDocument(id);
  forgetWhatWasRead();
}

export function removeDocumentsFrom(conversationId: string): void {
  if (deleteDocumentsFrom(conversationId) > 0) forgetWhatWasRead();
}

/** Any conversation may have read it, and the cache keeps what was read. */
function forgetWhatWasRead(): void {
  const engine = getTextEngine();
  for (const conversationId of Object.keys(
    chatState$.conversations.peek() ?? {},
  )) {
    void engine.forgetConversation(conversationId);
  }
}
