import type { ChatMessage } from "@/database/chat/types";
import { spokenMessages } from "@/features/chat/model/spoken-messages";
import { describe, expect, it } from "bun:test";

const message = (role: "user" | "assistant", content: string): ChatMessage => ({
  id: content,
  role,
  content,
  createdAt: "",
});
const talk = [message("user", "Oi"), message("assistant", "Olá")];

describe("spoken-messages (VOZ-79)", () => {
  it("mostra o que a pessoa está dizendo", () => {
    expect(
      spokenMessages(talk, { phase: "hearing", heard: "Hoje eu", reply: "" }),
    ).toMatchObject([{ role: "user", content: "Hoje eu" }]);
    // She began to talk, and nothing was understood yet
    expect(
      spokenMessages(talk, { phase: "hearing", heard: "Oi", reply: "Olá" }),
    ).toEqual([]);
  });

  it("mostra a resposta enquanto ela é escrita, e só uma vez", () => {
    const state = { phase: "speaking", heard: "Oi", reply: "Olá" } as const;
    expect(spokenMessages(talk.slice(0, 1), state)).toMatchObject([
      { role: "assistant", content: "Olá", _isStreaming: true },
    ]);
    expect(spokenMessages(talk, state)).toEqual([]);
    expect(spokenMessages([], state)).toEqual([]);
  });
});
