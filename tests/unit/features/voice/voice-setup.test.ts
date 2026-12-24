import type { ChatMessage } from "@/database/chat/types";
import { rankVoices } from "@/features/voice/model/pick-voice";
import { createSpeakAloud } from "@/features/voice/model/speak-aloud";
import { toVoiceMessages } from "@/features/voice/model/voice-messages";
import { describe, expect, it } from "bun:test";

const voice = (identifier: string, language: string, quality = "Default") => ({
  identifier,
  language,
  quality,
});

describe("rankVoices", () => {
  it("never picks a voice that needs the internet", () => {
    expect(
      rankVoices([
        voice("pt-br-x-afs-network", "pt-BR", "Enhanced"),
        voice("en-us-x-sfg-local", "en-US"),
      ]),
    ).toEqual([]);
  });

  it("prefers Brazilian Portuguese, then quality", () => {
    expect(
      rankVoices([
        voice("pt-pt-x-jfb-local", "pt-PT", "Enhanced"),
        voice("pt-BR-language", "pt-BR"),
        voice("pt-br-x-afs-local", "pt-BR", "Enhanced"),
      ]),
    ).toEqual(["pt-br-x-afs-local", "pt-BR-language", "pt-pt-x-jfb-local"]);
  });
});

describe("createSpeakAloud", () => {
  it("moves on from a voice that makes no sound and keeps the next", async () => {
    const tried: string[] = [];
    const speakAloud = createSpeakAloud(["a", "b", "c"], async (_, voice) => {
      tried.push(voice);
      return voice === "b";
    });
    await speakAloud("Oi.");
    await speakAloud("Tudo bem?");
    expect(tried).toEqual(["a", "b", "b"]);
  });

  it("rejects when no voice makes a sound", async () => {
    const speakAloud = createSpeakAloud(["a", "b"], async () => false);
    expect(speakAloud("Oi.")).rejects.toThrow();
  });
});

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
});
