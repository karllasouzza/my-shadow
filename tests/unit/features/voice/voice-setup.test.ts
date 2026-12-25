import type { ChatMessage } from "@/database/chat/types";
import { toVoiceMessages } from "@/features/voice/model/voice-messages";
import { describe, expect, it } from "bun:test";

describe("toVoiceMessages", () => {
  it("keeps what the person asked never to forget", () => {
    const messages = toVoiceMessages([
      { role: "system", content: "- 12/03/2026: Tenho um gato" },
      { role: "user", content: "Oi" },
    ]);
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[0].content).toEndWith("\n\n- 12/03/2026: Tenho um gato");
  });

  const message = (role: ChatMessage["role"], content: string) =>
    ({ id: content, role, content, createdAt: "" }) as ChatMessage;

  it("joins messages in a row from the same side and skips empty ones", () => {
    const messages = toVoiceMessages([
      message("user", "Oi"),
      message("assistant", " "),
      message("user", "Tudo bem?"),
      message("assistant", "Tudo."),
    ]);
    expect(messages.map(({ role }) => role)).toEqual([
      "system",
      "user",
      "assistant",
    ]);
    expect(messages[1].content).toBe("Oi\nTudo bem?");
  });

  it("tells the model which question opened the conversation", () => {
    const [system] = toVoiceMessages([], "O que você vem adiando?");
    expect(system.content).toContain("O que você vem adiando?");
  });
});

describe("voice-messages", () => {
  it("conta histórias por inteiro", () => {
    const [system] = toVoiceMessages([]);
    expect(system.content).toContain("uma a três frases curtas");
    expect(system.content).toMatch(/história[^.]*conte por inteiro/);
  });

  it("a abertura guardada vai nas instruções, e não se repete (PRO-05)", () => {
    const opening = "O que foi bom hoje?";
    const messages = toVoiceMessages(
      [
        { role: "system", content: "Nome: Karlla." },
        { role: "assistant", content: opening },
        { role: "user", content: "O almoço." },
      ],
      opening,
    );
    expect(messages.map(({ role }) => role)).toEqual(["system", "user"]);
    expect(messages[0].content.split(opening)).toHaveLength(2);
    expect(messages[0].content).toEndWith("Nome: Karlla.");
  });
});
