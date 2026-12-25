import {
  invitationFor,
  stepLabel,
  welcomeSteps,
} from "@/features/welcome/model/steps";
import { listAnswers, profileSummary } from "@/features/welcome/model/labels";
import { changeCatDraft } from "@/features/welcome/model/cat-draft";
import {
  firstDownload$,
  startFirstDownload,
} from "@/features/welcome/service/first-download";
import { native } from "../../../helpers/native";
import { describe, expect, it } from "bun:test";

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("primeiras telas", () => {
  it("pergunta tudo a quem acabou de instalar", () => {
    const steps = welcomeSteps({
      isNew: true,
      canSaveProfile: true,
      needsModel: true,
    });
    expect(steps).toEqual([
      "hello",
      "name",
      "treatment",
      "about",
      "cat",
      "abilities",
      "model",
      "ready",
    ]);
    expect(stepLabel(steps, "hello")).toBeNull();
    expect(stepLabel(steps, "name")).toBe("Passo 1 de 6");
    expect(stepLabel(steps, "model")).toBe("Passo 6 de 6");
  });

  it("não oferece o modelo a quem já tem um", () => {
    const steps = welcomeSteps({
      isNew: false,
      canSaveProfile: true,
      needsModel: false,
    });
    expect(steps[0]).toBe("name");
    expect(steps).not.toContain("model");
    expect(stepLabel(steps, "name")).toBe("Passo 1 de 5");
  });

  it("não pergunta o que não pode guardar com proteção", () => {
    const steps = welcomeSteps({
      isNew: true,
      canSaveProfile: false,
      needsModel: true,
    });
    expect(steps).toEqual(["hello", "abilities", "model", "ready"]);
  });
});

describe("quem recebe as perguntas", () => {
  const person = {
    hasBeenWelcomed: false,
    canReadConversations: true,
    hasConversations: false,
    isProfileEmpty: true,
  };

  it("abre as telas só na primeira vez", () => {
    expect(invitationFor(person)).toBe("welcome");
    expect(invitationFor({ ...person, hasBeenWelcomed: true })).toBe("none");
  });

  it("só convida quem já tem conversas", () => {
    const known = { ...person, hasConversations: true };
    expect(invitationFor(known)).toBe("card");
    expect(invitationFor({ ...known, isProfileEmpty: false })).toBe("none");
  });

  it("não trata como nova a pessoa com conversas que não abriram", () => {
    expect(invitationFor({ ...person, canReadConversations: false })).toBe(
      "card",
    );
  });
});

describe("primeiro modelo", () => {
  it("avisa a falha, tenta de novo e não baixa duas vezes", async () => {
    void startFirstDownload();
    void startFirstDownload();
    await settle();
    expect(native.downloads).toHaveLength(1);
    native.downloads[0].progress(42, 100);
    expect(firstDownload$.get()).toEqual({
      status: "downloading",
      progress: 42,
    });
    native.downloads[0].fail(new Error("sem internet"));
    await settle();
    expect(firstDownload$.status.get()).toBe("failed");

    void startFirstDownload();
    await settle();
    expect(firstDownload$.get()).toEqual({
      status: "downloading",
      progress: 0,
    });
    native.downloads[1].finish();
    await settle();
    expect(firstDownload$.status.get()).toBe("done");
  });
});

describe("sobre você", () => {
  it("mostra o que foi contado e o que falta", () => {
    const answers = listAnswers({
      name: "Júlia",
      treatment: "feminine",
      goals: ["ler", "dormir melhor"],
    });
    expect(answers.map(({ value }) => value)).toEqual([
      "Júlia",
      "No feminino",
      "Você não contou",
      "Ler, dormir melhor",
    ]);
    expect(profileSummary({ name: "Júlia" })).toBe("Você se chama Júlia");
    expect(profileSummary({ goals: ["ler"] })).toBe("O que você me contou");
    expect(profileSummary({})).toBe("Ainda não sei nada");
  });
});

describe("o gato", () => {
  it("sugere a voz pelo sexo, sem trocar a que a pessoa escolheu", () => {
    const start = { name: "Tom", look: "preto", voice: "feminina" } as const;
    const male = changeCatDraft(start, { sex: "male" });
    expect(male.voice).toBe("masculina");
    const chosen = changeCatDraft(male, { voice: "feminina" });
    expect(changeCatDraft(chosen, { sex: "male" }).voice).toBe("feminina");
  });
});
