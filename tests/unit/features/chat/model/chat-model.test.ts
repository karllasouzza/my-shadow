import {
  autoGenerateTitle,
  createChatConversation,
  createLastMessageSnippet,
} from "@/features/chat/model/chat-conversation";
import { createChatMessage } from "@/features/chat/model/chat-message";
import { describe, expect, it } from "bun:test";

describe("createChatMessage", () => {
  it("preenche id e data", () => {
    const message = createChatMessage("user", "Oi");
    expect(message).toMatchObject({ role: "user", content: "Oi" });
    expect(message.id).not.toBe(createChatMessage("user", "Oi").id);
    expect(new Date(message.createdAt).getTime()).toBeGreaterThan(0);
  });
});

describe("createChatConversation", () => {
  it("começa vazia, com o modelo escolhido", () => {
    expect(createChatConversation("Título", "m")).toMatchObject({
      title: "Título",
      messages: [],
      lastModelUsedId: "m",
    });
  });
});

describe("autoGenerateTitle", () => {
  it("usa a primeira mensagem e corta textos longos", () => {
    expect(autoGenerateTitle("  Oi  ")).toBe("Oi");
    expect(autoGenerateTitle("a".repeat(80))).toBe(`${"a".repeat(50)}...`);
  });
});

describe("createLastMessageSnippet", () => {
  it.each(["Resposta final [cancelado]", "Resposta final [erro na geração]"])(
    "remove o sufixo interno de %p",
    (content) => {
      expect(createLastMessageSnippet(content)).toBe("Resposta final");
    },
  );

  it("fica vazio sem conteúdo", () => {
    expect(createLastMessageSnippet("")).toBe("");
    expect(createLastMessageSnippet(undefined)).toBe("");
  });

  it("junta linhas e corta no limite", () => {
    expect(createLastMessageSnippet("a\n\n  b")).toBe("a b");
    expect(createLastMessageSnippet("abcdef", 3)).toBe("abc...");
  });
});
