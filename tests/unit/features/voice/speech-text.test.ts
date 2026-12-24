import {
  SentenceReader,
  cleanTranscript,
  toSpeakable,
} from "@/features/voice/model/speech-text";
import { describe, expect, it } from "bun:test";

describe("toSpeakable", () => {
  it("removes markdown, links and emojis", () => {
    expect(
      toSpeakable(
        "## Plano\n- **Ler** [um livro](https://a.b) 📚\n1. `Dormir`",
      ),
    ).toBe("Plano Ler um livro Dormir");
  });
});

describe("SentenceReader", () => {
  it("gives each sentence once, as soon as it is complete", () => {
    const reader = new SentenceReader();
    const text = "Entendi o que você sente. Vamos com calma hoje? Um passo só";
    const spoken: string[] = [];
    for (let end = 1; end <= text.length; end++) {
      spoken.push(...reader.read(text.slice(0, end)));
    }
    expect(spoken).toEqual([
      "Entendi o que você sente.",
      "Vamos com calma hoje?",
    ]);
    expect(reader.finish(text)).toEqual(["Um passo só"]);
    expect(reader.finish(text)).toEqual([]);
  });

  it("keeps short sentences together and does not break numbers", () => {
    const reader = new SentenceReader();
    expect(reader.finish("Oi. Tudo bem? Custa 3.5 reais por dia.")).toEqual([
      "Oi. Tudo bem?",
      "Custa três vírgula cinco reais por dia.",
    ]);
  });

  it("cuts long text without punctuation and loses no words", () => {
    const text = "palavra ".repeat(80).trim();
    const parts = new SentenceReader().finish(text);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join(" ")).toBe(text);
  });

  it("skips parts without anything to say", () => {
    expect(new SentenceReader().finish("🐈‍⬛ ... ")).toEqual([]);
  });
});

describe("cleanTranscript", () => {
  it("drops what Whisper invents from silence", () => {
    expect(cleanTranscript(" [Música] ")).toBe("");
    expect(cleanTranscript("Legendas pela comunidade Amara.org")).toBe("");
    expect(cleanTranscript("...")).toBe("");
  });

  it("keeps real speech", () => {
    expect(cleanTranscript(" Tchau, até amanhã. ")).toBe("Tchau, até amanhã.");
  });
});

describe("speech-text", () => {
  it("começa a falar no primeiro trecho", () => {
    const reader = new SentenceReader();
    expect(reader.read("Que dia difícil, ")).toEqual(["Que dia difícil,"]);
    // Only the first one is cut at a comma
    expect(reader.read("Que dia difícil, mas você conseguiu, viu? ")).toEqual([
      "mas você conseguiu, viu?",
    ]);
  });

  it("não começa com um trecho curto demais", () => {
    const reader = new SentenceReader();
    expect(reader.read("Entendi, ")).toEqual([]);
    expect(reader.read("Entendi, vamos lá: ")).toEqual(["Entendi, vamos lá:"]);
  });

  it("pula o que não tem palavras", () => {
    const reader = new SentenceReader();
    expect(reader.finish("🎉🎉 ```let a = 1``` *** ")).toEqual([]);
  });

  it("não lê código, mesmo com várias linhas e ainda sendo escrito", () => {
    const text =
      "Veja este exemplo:\n```js\nconst other = 2;\nreturn total. Depois;\n```\nPronto, é só isso.";
    const reader = new SentenceReader();
    const spoken: string[] = [];
    for (let end = 1; end <= text.length; end++) {
      spoken.push(...reader.read(text.slice(0, end)));
    }
    spoken.push(...reader.finish(text));
    expect(spoken).toEqual(["Veja este exemplo:", "Pronto, é só isso."]);
  });

  it("começa a falar antes quando a primeira frase é longa", () => {
    const text =
      "Eu entendo que esta semana foi corrida demais para você e que sobrou pouco tempo para descansar e ler. Depois a gente continua.";
    const [first, ...rest] = new SentenceReader().finish(text);
    expect(first.length).toBeLessThanOrEqual(60);
    expect([first, ...rest].join(" ")).toBe(text);
    expect(rest[0].length).toBeLessThanOrEqual(220);
  });
});
