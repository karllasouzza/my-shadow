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

describe("perguntas que o app responde", () => {
  it.each([
    "Qual é o meu nome?",
    "Você sabe como eu me chamo?",
    "qual meu nome",
  ])("%s", (question) => {
    expect(answerFromProfile(question, JULIA as never)).toBe(
      "Seu nome é Júlia.",
    );
    expect(answerFromProfile(question, {})).toContain("não me contou");
  });

  it("repete o que a pessoa contou do trabalho", () => {
    expect(answerFromProfile("Com o que eu trabalho?", JULIA as never)).toBe(
      "Você me contou assim: “Sou enfermeira”.",
    );
  });

  it("deixa o resto com o modelo", () => {
    for (const text of [
      "Qual é o nome do meu gato?",
      "Qual é o meu nome em japonês?",
      "O que eu faço agora?",
    ]) {
      expect(answerFromProfile(text, JULIA as never)).toBeNull();
    }
  });
});
