import {
  asksForStory,
  continuesStory,
  findRepetition,
  toStoryMessages,
} from "@/features/voice/model/story-request";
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
      "Quero uma história.",
      "Quero mais uma história curta",
      "Me conta, por favor, uma bela história.",
      "Quero que você conte uma história",
    ]) {
      expect(asksForStory(text), text).toBe(true);
    }
  });

  it("pede a história inteira, sem as instruções da conversa", () => {
    const messages = toStoryMessages("Me conta uma história.");
    expect(messages.map(({ role }) => role)).toEqual(["system", "user"]);
    expect(messages[1].content).toContain("começo, meio e fim");
    expect(JSON.stringify(messages)).not.toContain("frases curtas");
  });

  it("continua a história que já contou", () => {
    const messages = toStoryMessages("Continua a história", "Era uma vez");
    expect(messages.at(-2)).toEqual({
      role: "assistant",
      content: "Era uma vez",
    });
  });

  it("percebe quando o texto começa a se repetir", () => {
    const first = "O gato olhou para a janela e viu a lua brilhar no céu. ";
    const text = `${first}Ele dormiu. ${first}`;
    expect(findRepetition(text)).toBe(text.indexOf(" O gato"));
    expect(findRepetition(`${first}Ele dormiu. Ele dormiu.`)).toBeNull();
  });

  it("aceita um pedido curto só depois de uma história", () => {
    for (const text of [
      "Continua.",
      "Conta mais!",
      "E depois?",
      "Mais, por favor",
    ]) {
      expect(asksForStory(text, true), text).toBe(true);
      expect(continuesStory(text, true), text).toBe(true);
    }
    for (const text of ["Que bom!", "Não conta mais nada", "E você, dormiu?"]) {
      expect(asksForStory(text, true), text).toBe(false);
    }
    expect(continuesStory("Me conta outra", true)).toBe(false);
  });

  it("não confunde com o que a pessoa quer contar", () => {
    for (const text of [
      "Quero te contar uma história",
      "Deixa eu te contar uma historia que aconteceu hoje",
      "Quero contar para você uma história",
      "Minha prova de história foi ruim",
      "Conta comigo",
      "Eu gosto de ler histórias.",
      "Faz tempo que não estudo história.",
      "Ela conta uma história triste.",
      "Quero escrever uma história.",
      "Continua.",
      "Conta mais.",
      "Tudo bem com você?",
    ]) {
      expect(asksForStory(text), text).toBe(false);
    }
  });
});
