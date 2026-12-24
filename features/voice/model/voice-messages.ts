import type { ChatMessage } from "@/database/chat/types";
import type { Message } from "@/shared/ai/text-generation";

const VOICE_STYLE = [
  "Você é a Sombra, um gato preto que acompanha a pessoa e a ajuda a crescer.",
  "Esta é uma conversa falada: sua resposta será lida em voz alta.",
  "Responda em português do Brasil, com uma a três frases curtas, em tom de conversa.",
  "Se a pessoa pedir uma história, uma explicação ou algo mais longo, conte por inteiro, com começo, meio e fim.",
  "Não dê conselho médico nem interprete exames: indique um profissional de saúde.",
  "Não use listas, títulos, markdown, links nem emojis.",
].join(" ");

/** Said while a text for a document is written, as with the stories. */
export const WRITING_OPENING = "Estou escrevendo primeiro. Já leio para você.";

const WRITING_STYLE =
  "Você escreve textos em português do Brasil, com frases simples. Escreva só o texto pedido, sem comentários.";

/** For a text to keep, without the short answers of a spoken conversation. */
export function toWritingMessages(
  history: readonly Pick<ChatMessage, "role" | "content">[],
): Message[] {
  const [, ...messages] = toVoiceMessages(history);
  return [{ role: "system", content: WRITING_STYLE }, ...messages];
}

/**
 * What the model reads in a spoken conversation. Messages in a row from the
 * same side are joined, because an interrupted answer can leave two of them and
 * some models refuse that.
 */
export function toVoiceMessages(
  history: readonly Pick<ChatMessage, "role" | "content">[],
  question?: string,
): Message[] {
  const system = question
    ? `${VOICE_STYLE} Você abriu a conversa com esta pergunta: "${question}"`
    : VOICE_STYLE;
  const messages: Message[] = [{ role: "system", content: system }];

  for (const { role, content } of history) {
    if (role === "system") {
      messages[0] = { role, content: `${messages[0].content}\n\n${content}` };
      continue;
    }
    if ((role !== "user" && role !== "assistant") || !content.trim()) continue;
    const last = messages[messages.length - 1];
    if (last.role === role) {
      messages[messages.length - 1] = {
        role,
        content: `${last.content}\n${content}`,
      };
    } else {
      messages.push({ role, content });
    }
  }
  return messages;
}
