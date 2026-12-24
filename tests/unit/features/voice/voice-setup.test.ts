import type { ChatMessage } from "@/database/chat/types";
import { pickVoice } from "@/features/voice/model/pick-voice";
import { toVoiceMessages } from "@/features/voice/model/voice-messages";
import { describe, expect, it } from "bun:test";

const voice = (identifier: string, language: string, quality = "Default") => ({
  identifier,
  language,
  quality,
});

describe("pickVoice", () => {
  it("never picks a voice that needs the internet", () => {
    expect(
      pickVoice([
        voice("pt-br-x-afs-network", "pt-BR", "Enhanced"),
        voice("en-us-x-sfg-local", "en-US"),
      ]),
    ).toBeNull();
  });

  it("prefers Brazilian Portuguese, then quality", () => {
    expect(
      pickVoice([
        voice("pt-pt-x-jfb-local", "pt-PT", "Enhanced"),
        voice("pt-BR-language", "pt-BR"),
        voice("pt-br-x-afs-local", "pt-BR", "Enhanced"),
      ]),
    ).toBe("pt-br-x-afs-local");
  });
});

describe("toVoiceMessages", () => {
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
