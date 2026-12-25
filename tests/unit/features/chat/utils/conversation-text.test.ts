import type { ChatConversation, ChatMessage } from "@/database/chat/types";
import {
  conversationFileName,
  conversationText,
} from "@/features/chat/utils/conversation-text";
import { describe, expect, test } from "bun:test";

const now = new Date(2026, 11, 24, 14, 5);

const message = (
  role: ChatMessage["role"],
  content: string,
  date: Date = now,
  more: Partial<ChatMessage> = {},
): ChatMessage => ({
  id: content,
  role,
  content,
  createdAt: date.toISOString(),
  ...more,
});

const conversation = (...messages: ChatMessage[]): ChatConversation => ({
  id: "c",
  title: "Um dia difícil",
  messages,
  createdAt: now.toISOString(),
});

describe("conversationText", () => {
  test("traz todas as mensagens em ordem, com quem falou, dia e hora", () => {
    const text = conversationText(
      conversation(
        message("user", "Oi", new Date(2026, 11, 23, 9, 3)),
        message("assistant", "Olá!", new Date(2026, 11, 23, 9, 4)),
        message("user", "Voltei"),
      ),
      now,
    );
    expect(text).toBe(
      `Um dia difícil
Conversa com a Sombra, exportada em 24 de dezembro de 2026 às 14:05

--- 23 de dezembro de 2026 ---

Você (09:03):
Oi

Sombra (09:04):
Olá!

--- 24 de dezembro de 2026 ---

Você (14:05):
Voltei
`,
    );
  });

  test("deixa de fora o pensamento, as ferramentas e as mensagens vazias", () => {
    const text = conversationText(
      conversation(
        message("system", "INSTRUÇÕES"),
        message("tool", "RESULTADO"),
        message("assistant", " "),
        message("assistant", "Pronto", now, { reasoning_content: "PENSANDO" }),
      ),
      now,
    );
    expect(text).not.toMatch(/INSTRUÇÕES|RESULTADO|PENSANDO/);
    expect(text.match(/Sombra \(/g)).toHaveLength(1);
  });

  test("aceita datas que o banco devolve como Date depois de reabrir", () => {
    const reopened = message("user", "Oi");
    (reopened as { createdAt: unknown }).createdAt = now;
    expect(conversationText(conversation(reopened), now)).toContain(
      "Você (14:05):",
    );
  });

  test("tira as marcas de Markdown só das respostas, sem mexer em código", () => {
    const answer = [
      "## Plano",
      "- **Beber** *água*",
      "* 2 * 3 * 4",
      "Veja [o guia](https://a.com/b) e `x`",
      "```js",
      "const a = b ** 2; // **não**",
      "```",
    ].join("\n");
    const text = conversationText(
      conversation(message("user", "**eu**"), message("assistant", answer)),
      now,
    );
    expect(text).toContain("**eu**");
    expect(text).toContain(
      [
        "Plano",
        "- Beber água",
        "* 2 * 3 * 4",
        "Veja o guia (https://a.com/b) e x",
        "const a = b ** 2; // **não**",
      ].join("\n"),
    );
  });
});

describe("conversationFileName", () => {
  test("tira o que não pode em nome de arquivo e limita o tamanho", () => {
    expect(conversationFileName('Eu/ela: "o quê?"', now)).toBe(
      "Eu ela o quê 2026-12-24.txt",
    );
    expect(conversationFileName("Me dê três ide...", now)).toBe(
      "Me dê três ide 2026-12-24.txt",
    );
    expect(conversationFileName("...", now)).toBe("Conversa 2026-12-24.txt");
    expect([...conversationFileName("🐈".repeat(80), now)]).toHaveLength(75);
  });
});
