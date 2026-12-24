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
  it("gives each piece once, without waiting for the end", () => {
    const reader = new SentenceReader();
    const text =
      "Entendi o que você sente. Vamos com calma hoje? Um passo de cada vez";
    const spoken: string[] = [];
    for (let end = 1; end <= text.length; end++) {
      spoken.push(...reader.read(text.slice(0, end)));
    }
    expect(spoken).toEqual([
      "Entendi o que você sente.",
      "Vamos com calma hoje?",
    ]);
    expect(reader.finish(text)).toEqual(["Um passo de cada vez"]);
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
  const STORY =
    "Havia um gato chamado Pompom que vivia num lindo jardim florido. Todos os dias, ele saía para brincar com o cachorro Max, correndo entre as flores coloridas do parque que ficava ao lado da casa onde os dois moravam.";

  it("fala em trechos curtos que vão crescendo", () => {
    const pieces = new SentenceReader().finish(STORY);
    expect(pieces.slice(0, 3)).toEqual([
      "Havia um gato chamado Pompom",
      "que vivia num lindo jardim florido.",
      "Todos os dias, ele saía para brincar com o cachorro",
    ]);
    expect(pieces.join(" ")).toBe(STORY);
    const sizes = pieces.map((piece) => piece.split(" ").length);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(15);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(3);
  });

  it("começa com cinco palavras, antes de a frase terminar", () => {
    const reader = new SentenceReader();
    expect(reader.read("Havia um gato chamado Pompom que ")).toEqual([]);
    expect(reader.read("Havia um gato chamado Pompom que vivia ")).toEqual([
      "Havia um gato chamado Pompom",
    ]);
  });

  it("não corta depois de uma palavra que pede a próxima", () => {
    const reader = new SentenceReader();
    expect(
      reader.read("A Lua brilhava em cima de uma casa muito velha e ")[0],
    ).toBe("A Lua brilhava em cima");
    expect(
      new SentenceReader().read(
        "Ele queria muito falar com a menina que morava ",
      )[0],
    ).toBe("Ele queria muito falar com a menina");
  });

  it("não deixa uma ou duas palavras sozinhas no fim", () => {
    expect(
      new SentenceReader().finish("Que bom falar com você hoje, Karlla."),
    ).toEqual(["Que bom falar com você hoje, Karlla."]);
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
});
