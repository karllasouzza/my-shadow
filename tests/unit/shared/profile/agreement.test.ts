import { agreeWith } from "@/shared/profile/agreement";
import { describe, expect, it } from "bun:test";

const feminine = (text: string, request?: string) =>
  agreeWith(text, "feminine", request);

describe("tratamento da pessoa na resposta", () => {
  // Phrases that the Tucano 2 wrote for someone treated in the feminine
  it.each([
    ["Seja bem-vindo, Ariel!", "Seja bem-vinda, Ariel!"],
    [
      "Você deve ter se sentido orgulhoso, realizado e feliz.",
      "Você deve ter se sentido orgulhosa, realizada e feliz.",
    ],
    [
      "Você está se sentindo cansado ou estressado, Júlia?",
      "Você está se sentindo cansada ou estressada, Júlia?",
    ],
    ["É normal sentir-se exausto.", "É normal sentir-se exausta."],
    ["Lembre-se: você não está sozinho.", "Lembre-se: você não está sozinha."],
    ["Estou aqui para ajudá-lo(a).", "Estou aqui para ajudá-la."],
    ["Bom dia, meu querido!", "Bom dia, minha querida!"],
    ["Se você estiver pronto(a), vamos.", "Se você estiver pronta, vamos."],
  ])("%s", (wrong, right) => {
    expect(feminine(wrong)).toBe(right);
    expect(feminine(right)).toBe(right);
  });

  it("não mexe no que é de outra pessoa ou do gato", () => {
    for (const text of [
      "Seu irmão está cansado e você pode ajudar.",
      "Seu amigo está chateado. Converse com o seu amigo.",
      "Estou animado para conversar com você.",
      "Você é um ser único.",
      "Você tem um dia ocupado amanhã.",
      "Obrigado por contar.",
      "Vocês estão cansados.",
      "O texto está pronto, você só precisa enviar.",
    ]) {
      expect(feminine(text)).toBe(text);
    }
    expect(feminine("Estou muito animado(a) por você.")).toBe(
      "Estou muito animado por você.",
    );
  });

  it("não mexe em um texto pedido para outra pessoa", () => {
    const letter = "Pai, você está cansado?";
    expect(feminine(letter, "Escreva um bilhete para meu pai")).toBe(letter);
  });

  it("corrige também para o masculino", () => {
    expect(
      agreeWith("Você está cansada e sozinha. Bem-vinda(o)!", "masculine"),
    ).toBe("Você está cansado e sozinho. Bem-vindo!");
  });

  it("usa a forma sem gênero quando ela existe", () => {
    expect(
      agreeWith("Seja bem-vindo(a)! Como posso ajudá-lo hoje?", "neutral"),
    ).toBe("Boas-vindas! Como posso te ajudar hoje?");
  });

  it("não mexe em nada sem a pessoa escolher", () => {
    expect(agreeWith("Você está cansado?", undefined)).toBe(
      "Você está cansado?",
    );
  });

  it("dá conta de uma resposta longa a cada palavra", () => {
    const long = "Você está muito, muito, bem e feliz e ".repeat(400);
    const start = performance.now();
    feminine(long);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
