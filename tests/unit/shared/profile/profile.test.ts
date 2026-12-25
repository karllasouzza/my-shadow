import {
  answerFromProfile,
  clearProfile,
  getProfile,
  isProfileEmpty,
  onProfileChanged,
  saveProfile,
  startWithProfile,
  withProfile,
} from "@/shared/profile";
import { forgetEverything, remember } from "@/shared/memory";
import { beforeEach, describe, expect, it, mock } from "bun:test";

const user = (content: string) => ({ role: "user", content });
const JULIA = {
  name: "Júlia",
  treatment: "feminine",
  occupation: "Sou enfermeira",
  goals: ["ler"],
} as const;

beforeEach(clearProfile);

describe("dados da pessoa", () => {
  it("guarda, corrige uma resposta e apaga tudo", () => {
    expect(isProfileEmpty()).toBe(true);
    saveProfile({ ...JULIA, goals: ["ler"] });
    saveProfile({ name: "  Ju\nlia " });
    expect(getProfile()).toEqual({ ...JULIA, goals: ["ler"], name: "Ju lia" });
    saveProfile({ occupation: undefined });
    expect(getProfile().occupation).toBeUndefined();
    expect(getProfile().treatment).toBe("feminine");
    clearProfile();
    expect(isProfileEmpty()).toBe(true);
  });

  it("limita o que vai para o modelo", () => {
    saveProfile({
      name: "a".repeat(200),
      goals: ["ler", "inventado", "estudar", "me mexer", "criar coisas"],
    });
    expect(getProfile().name).toHaveLength(30);
    expect(getProfile().goals).toEqual(["ler", "estudar", "me mexer"]);
  });

  it("avisa quando muda algo que o modelo pode ter lido", () => {
    const listener = mock(() => {});
    const stop = onProfileChanged(listener);
    saveProfile({ name: "Júlia" });
    expect(listener).not.toHaveBeenCalled();
    saveProfile({ name: "Júlia" });
    expect(listener).not.toHaveBeenCalled();
    saveProfile({ name: "Ju" });
    clearProfile();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe("o que o modelo lê", () => {
  const profile = { ...JULIA, goals: ["ler"] };

  it("abre a conversa com o nome e o tratamento, e nada mais", () => {
    const messages = [user("Oi")];
    expect(withProfile(messages, profile)).toEqual([
      {
        role: "system",
        content:
          "A usuária se chama Júlia. Trate a usuária por você, no feminino.",
      },
      user("Oi"),
    ]);
    expect(messages).toEqual([user("Oi")]);
  });

  it("não deduz o tratamento pelo nome", () => {
    const [start] = withProfile([user("Oi")], { name: "Júlia" });
    expect(start.content).toBe("A pessoa se chama Júlia.");
  });

  it("não muda nada para quem pulou as perguntas", () => {
    expect(withProfile([user("Oi")], {})).toEqual([user("Oi")]);
  });

  it("junta com as lembranças que já abrem a conversa", () => {
    const pinned = { role: "system", content: "Lembranças" };
    const next = startWithProfile([pinned, user("Oi")], profile);
    expect(next).toHaveLength(2);
    expect(next[0].content).toStartWith("Lembranças\n\nA usuária");
  });

  it("só leva a ocupação e os objetivos quando podem ajudar", () => {
    const work = withProfile([user("Tive um dia ruim no trabalho")], profile);
    expect(work[1].content).toContain("Sou enfermeira");
    expect(work[1].content).not.toContain("Quer mais");
    const idea = withProfile([user("Me dê uma sugestão para hoje")], profile);
    expect(idea[1].content).toContain("Quer mais na vida: ler");
    // The engine keeps the conversation, without what was only for one answer
    const history = startWithProfile([user("Meu trabalho")], profile);
    expect(history[1]).toEqual(user("Meu trabalho"));
  });
});

describe("mensagens que usam o nome da pessoa", () => {
  const read = (content: string) =>
    withProfile([user(content)], { name: "Júlia" })[1].content;

  it.each(["Escreva um poema com o meu nome", "Meu nome é bonito?"])(
    "levam o nome junto: %s",
    (message) => {
      expect(read(message)).toBe(
        `O nome de quem escreve é Júlia.\n\n${message}`,
      );
    },
  );

  it.each(["Meu nome é Ana", "Qual é o nome do rio?"])(
    "não levam o nome: %s",
    (message) => expect(read(message)).toBe(message),
  );
});

describe("perguntas que o app responde", () => {
  it.each([
    "Qual é o meu nome?",
    "Você sabe como eu me chamo?",
    "qual meu nome",
    "Como me chamo?",
    "Como que eu me chamo?",
    "Como é que eu me chamo?",
    "Você sabe meu nome?",
    "Qual que é o meu nome?",
    "E qual é o meu nome?",
    "Me diz meu nome, por favor",
    "Você ainda lembra do meu nome?",
    "Meu nome é qual?",
    "Oi, Sombra! Como eu me chamo?",
    "Não, eu perguntei o meu nome",
    "Diga para mim qual é o meu nome",
    "Com quem você está falando?",
    "Qual é o nome da usuária?",
  ])("%s", (question) => {
    expect(answerFromProfile(question, JULIA as never)).toBe(
      "Seu nome é Júlia.",
    );
    expect(answerFromProfile(question, {})).toContain("não me contou");
  });

  it.each([
    "Com o que eu trabalho?",
    "Qual é a minha profissão?",
    "Você sabe o que eu faço da vida?",
  ])("repete o que a pessoa contou do trabalho: %s", (question) => {
    expect(answerFromProfile(question, JULIA as never)).toBe(
      "Você me contou assim: “Sou enfermeira”.",
    );
    expect(answerFromProfile(question, {})).toContain("não me contou");
  });

  it("repete os objetivos", () => {
    const profile = { goals: ["ler", "estudar", "me mexer"] };
    expect(answerFromProfile("Quais são os meus objetivos?", profile)).toBe(
      "Você quer mais disto na vida: ler, estudar e me mexer.",
    );
  });

  it.each(["O que você sabe sobre mim?", "Quem sou eu?", "Você me conhece?"])(
    "conta tudo o que sabe: %s",
    (question) => {
      expect(answerFromProfile(question, JULIA as never)).toBe(
        "Você se chama Júlia. Sobre o que faz, você me contou: “Sou enfermeira”. Você quer mais disto na vida: ler.",
      );
      expect(answerFromProfile(question, {})).toContain("não me contou");
    },
  );

  it("conta também as lembranças mais novas", () => {
    for (const [day, text] of ["Moro em Recife", "Tenho um irmão"].entries()) {
      remember({
        text,
        saidAt: `2026-12-0${day + 1}T10:00:00.000Z`,
        conversationId: "c",
        messageId: `m${day}`,
      } as never);
    }
    expect(answerFromProfile("O que você sabe de mim?", {})).toBe(
      "Você também me pediu para lembrar: “Tenho um irmão” e “Moro em Recife”.",
    );
    forgetEverything();
  });

  it("deixa o resto com o modelo", () => {
    for (const text of [
      "Qual é o nome do meu gato?",
      "Qual é o meu nome em japonês?",
      "O que eu faço agora?",
      "Meu nome é Ana",
      "Meu nome é",
      "Não fala meu nome",
      "Para de falar meu nome",
      "Eu não gosto do meu nome",
      "Escreva um poema com o meu nome",
      "Quem sou eu para julgar?",
      "Como chamo um táxi?",
      "Me ajuda com os meus objetivos",
      "O que ele sabe sobre mim?",
    ]) {
      expect(answerFromProfile(text, JULIA as never)).toBeNull();
    }
  });
});
