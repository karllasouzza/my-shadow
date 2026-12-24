import { asksForStory } from "@/features/voice/model/story-request";
import { describe, expect, it } from "bun:test";

describe("story-request", () => {
  it("reconhece pedidos de história", () => {
    for (const text of [
      "Me conta uma história de um gato.",
      "Conte uma historinha pra eu dormir",
      "Você pode contar uma história?",
      "Inventa uma fábula sobre a lua",
      "Conta outra!",
      "Continua a história",
      "Quero ouvir uma história",
      "Faz uma história de aventura",
    ]) {
      expect(asksForStory(text), text).toBe(true);
    }
  });

  it("não confunde com o que a pessoa quer contar", () => {
    for (const text of [
      "Quero te contar uma história",
      "Deixa eu te contar uma historia que aconteceu hoje",
      "Quero contar para você uma história",
      "Minha prova de história foi ruim",
      "Conta comigo",
      "Tudo bem com você?",
    ]) {
      expect(asksForStory(text), text).toBe(false);
    }
  });
});
