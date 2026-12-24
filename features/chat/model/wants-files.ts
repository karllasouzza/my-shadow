import type { ChatMessage } from "@/database/chat/types";
import { normalize } from "@/shared/safety/normalize";

const ABOUT_FILES =
  /\b(?:arquivos?|documentos?|pdfs?|planilhas?|word|excel|powerpoint|docx|xlsx|pptx|(?:no|do|meu) celular|downloads?)\b/;

/**
 * Whether to offer the tools that read the files of the phone. When they are
 * always there, small models ask to open the files in the middle of a story.
 * Like the web search, they stay once a conversation needed them.
 */
export function wantsFiles(messages: readonly ChatMessage[]): boolean {
  return messages.some(
    ({ role, content }) =>
      role === "user" && ABOUT_FILES.test(normalize(content)),
  );
}
