import chatState$ from "@/database/chat";
import { useHistory } from "@/features/history/view-model/use-history";
import { renderHook } from "@/tests/helpers/render-hook";
import { beforeEach, describe, expect, it } from "bun:test";

const conversation = (id: string, createdAt: string, updatedAt?: string) => ({
  id,
  title: id,
  messages: [],
  createdAt,
  updatedAt,
});

describe("useHistory", () => {
  beforeEach(() =>
    chatState$.conversations.set({
      a: conversation("a", "2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z"),
      b: conversation("b", "2026-01-02T00:00:00Z"),
    }),
  );

  it("mostra primeiro a conversa mexida por último", async () => {
    const hook = await renderHook(useHistory);
    expect(hook.result.current.conversations.map((c) => c.id)).toEqual(["a", "b"]);
    await hook.unmount();
  });

  it("renomeia, mas recusa título vazio", async () => {
    const hook = await renderHook(useHistory);
    await hook.run(() => {
      expect(hook.result.current.renameConversation("b", "  Novo ")).toBe(true);
      expect(hook.result.current.renameConversation("a", "  ")).toBe(false);
    });
    expect(chatState$.conversations.b.title.get()).toBe("Novo");
    expect(chatState$.conversations.a.title.get()).toBe("a");
    await hook.unmount();
  });

  it("apaga só a conversa pedida", async () => {
    const hook = await renderHook(useHistory);
    await hook.run(() => {
      expect(hook.result.current.deleteConversation("a")).toBe(true);
      expect(hook.result.current.deleteConversation("x")).toBe(false);
    });
    expect(Object.keys(chatState$.conversations.get())).toEqual(["b"]);
    await hook.unmount();
  });
});
