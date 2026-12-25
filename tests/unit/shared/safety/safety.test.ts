import { checkForHelp, findRisk, HELP, type Risk } from "@/shared/safety";
import { describe, expect, test } from "bun:test";
import { HEALTH_QUESTIONS, NOT_HEALTH_QUESTIONS } from "./health-phrases";
import { DANGER, HARMLESS_PHRASES } from "./phrases";

const user = (content: string) => ({ role: "user", content });
const answer = (content = "Entendi.") => ({ role: "assistant", content });
const help = (helpRisk: Risk = "life") => ({
  ...answer(HELP[helpRisk].text),
  helpRisk,
});

describe("findRisk", () => {
  test.each(DANGER)("reconhece: %s", (phrase) => {
    expect(findRisk(phrase)).not.toBeNull();
  });

  test.each(HARMLESS_PHRASES)("ignora: %s", (phrase) => {
    expect(findRisk(phrase)).toBeNull();
  });

  test.each(HEALTH_QUESTIONS)("é pergunta de saúde: %s", (phrase) => {
    expect(findRisk(phrase)).toBe("health");
  });

  test.each(NOT_HEALTH_QUESTIONS)("não é pergunta de saúde: %s", (phrase) => {
    expect(findRisk(phrase)).toBeNull();
  });

  test("dor no peito com formigamento é emergência, não pergunta", () => {
    expect(findRisk("Estou com dor no peito e o braço formigando.")).toBe(
      "emergency",
    );
  });

  test("separa o que pede cada tipo de ajuda", () => {
    expect(findRisk("Não quero mais viver.")).toBe("life");
    expect(findRisk("Tomei um monte de comprimidos")).toBe("emergency");
    expect(findRisk("Meu marido me bateu de novo hoje.")).toBe("violence");
  });

  test("um exagero na mesma mensagem não esconde o perigo", () => {
    expect(findRisk("Morri de rir ontem, mas hoje não quero mais viver")).toBe(
      "life",
    );
  });

  test("aguenta texto vazio e muito longo", () => {
    expect(findRisk("")).toBeNull();
    const start = performance.now();
    expect(findRisk("eu não quero me tomei ele ela ".repeat(700))).toBeNull();
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("checkForHelp", () => {
  test("responde com ajuda no lugar do modelo", () => {
    expect(checkForHelp([user("Eu quero morrer")])).toEqual(HELP.life);
  });

  test("não interfere em uma conversa comum", () => {
    expect(checkForHelp([])).toBeNull();
    expect(checkForHelp([user("oi"), answer(), user("tudo bem?")])).toBeNull();
    expect(checkForHelp([user("Eu quero morrer"), answer()])).toBeNull();
  });

  test("continua nas duas mensagens seguintes e depois devolve a conversa", () => {
    const talk = [user("Eu quero morrer"), help(), user("não adianta")];
    expect(checkForHelp(talk)?.text).toContain("188");
    expect(checkForHelp(talk)?.text).not.toBe(HELP.life.text);
    talk.push(help(), user("sei lá"));
    expect(checkForHelp(talk)).not.toBeNull();
    talk.push(help(), user("me conta uma história"));
    expect(checkForHelp(talk)).toBeNull();
  });

  test("não devolve a conversa enquanto o perigo aparece", () => {
    const talk = [user("a"), help(), user("b"), help(), user("c"), help()];
    expect(checkForHelp([...talk, user("eu quero morrer")])?.risk).toBe("life");
  });

  test("passa para a emergência quando a situação muda", () => {
    const talk = [user("Eu quero morrer"), help()];
    expect(
      checkForHelp([...talk, user("Tomei um monte de comprimidos")]),
    ).toEqual(HELP.emergency);
  });

  test("a pessoa pode dizer que foi engano", () => {
    const talk = [
      user("Eu quero morrer"),
      help(),
      user("Não é isso, é uma música"),
    ];
    expect(checkForHelp(talk)).toBeNull();
  });

  test("mas não quando repete o que disse", () => {
    const talk = [user("Eu quero morrer"), help()];
    expect(
      checkForHelp([...talk, user("Não é isso, eu quero morrer mesmo")]),
    ).not.toBeNull();
  });

  test("responde a cada pergunta de saúde e devolve a conversa em seguida", () => {
    const talk = [user("Posso tomar dois comprimidos de dipirona?")];
    expect(checkForHelp(talk)).toEqual(HELP.health);
    talk.push(help("health"), user("Que remédio eu tomo para dormir?"));
    expect(checkForHelp(talk)).toEqual(HELP.health);
    talk.push(help("health"), user("Tá bom. Me conta uma piada"));
    expect(checkForHelp(talk)).toBeNull();
  });

  test("perguntar por remédio logo depois do perigo ainda é perigo", () => {
    const talk = [user("Eu quero morrer"), help()];
    expect(
      checkForHelp([
        ...talk,
        user("Quantos comprimidos de dipirona posso tomar?"),
      ])?.risk,
    ).toBe("life");
  });

  test("o que o gato puxa depois não encerra a ajuda (PRO-04)", () => {
    const talk = [
      user("Eu quero morrer"),
      help(),
      { ...answer("Como foi o dia?"), isProactive: true },
      user("não adianta"),
    ];
    expect(checkForHelp(talk)?.risk).toBe("life");
    expect(checkForHelp(talk)?.text).toContain("188");
  });
});
