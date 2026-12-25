import chatState$ from "@/database/chat";
import { createChatMessage } from "@/features/chat/model/chat-message";
import { useConversation } from "@/features/chat/view-model/hooks/useConversation";
import { renderHook } from "@/tests/helpers/render-hook";
import { beforeEach, describe, expect, it } from "bun:test";

const stored = (id: string) => chatState$.conversations.get()[id];

describe("useConversation", () => {
  beforeEach(() => chatState$.conversations.set({}));

  it("salva mensagens e dá título à conversa pela primeira", async () => {
    const hook = await renderHook(useConversation);
    let id = "";
    await hook.run(() => {
      id = hook.result.current.create("m");
      hook.result.current.addMessage(id, createChatMessage("user", "Bom dia"));
    });
    expect(hook.result.current.title).toBe("Bom dia");
    expect(stored(id).messages.map((m) => m.content)).toEqual(["Bom dia"]);
    await hook.unmount();
  });

  it("remove só a última resposta ao tentar de novo", async () => {
    const hook = await renderHook(useConversation);
    let id = "";
    await hook.run(() => {
      id = hook.result.current.create("m");
      hook.result.current.addMessage(id, createChatMessage("user", "Oi"));
      hook.result.current.addMessage(id, createChatMessage("assistant", "Olá"));
      hook.result.current.removeLastAssistant(id);
    });
    expect(stored(id).messages.map((m) => m.role)).toEqual(["user"]);
    expect(stored(id).lastMessage).toBe("Oi");
    await hook.unmount();
  });

  it("tira também o que o gato puxou depois da resposta (PRO-07)", async () => {
    const hook = await renderHook(useConversation);
    let id = "";
    await hook.run(() => {
      const { addMessage, create, removeLastAssistant } = hook.result.current;
      id = create("m");
      for (const [role, text] of [
        ["user", "Oi"],
        ["assistant", "Olá"],
        ["user", "Tudo bem?"],
        ["assistant", "Tudo."],
        ["assistant", "E o dia?"],
      ] as const) {
        addMessage(id, createChatMessage(role, text));
      }
      removeLastAssistant(id);
    });
    expect(stored(id).messages.map((m) => m.content)).toEqual([
      "Oi",
      "Olá",
      "Tudo bem?",
    ]);
    await hook.unmount();
  });

  // FALHA CONHECIDA: createLastMessageSnippet existe, mas ninguém a usa; o
  // histórico mostra o sufixo interno "[cancelado]".
  it.failing("guarda a prévia do histórico sem o sufixo interno", async () => {
    const hook = await renderHook(useConversation);
    let id = "";
    await hook.run(() => {
      id = hook.result.current.create("m");
      hook.result.current.addMessage(
        id,
        createChatMessage("assistant", "Resposta [cancelado]"),
      );
    });
    expect(stored(id).lastMessage).toBe("Resposta");
  });
});
