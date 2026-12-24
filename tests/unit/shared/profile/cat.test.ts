import { toVoiceMessages } from "@/features/voice/model/voice-messages";
import { webQuery } from "@/features/chat/model/web-request";
import {
  agreeWith,
  answerFromProfile,
  calledAsSombra,
  capitalize,
  clearProfile,
  describeCat,
  getCat,
  LOOK_IDS,
  LOOKS,
  saveProfile,
  withProfile,
  type CatLook,
} from "@/shared/profile";
import { APARENCIAS } from "@/components/cat/rig/estilo";
import app from "@/app.json";
import { afterEach, describe, expect, it } from "bun:test";

const NINA = { cat: { name: "Nina", sex: "female" } } as const;

afterEach(() => {
  saveProfile({ cat: undefined });
  clearProfile();
});

describe("o gato", () => {
  it("é a Sombra até a pessoa escolher", () => {
    expect(getCat()).toMatchObject({ the: "a Sombra", kind: "um gato preto" });
    saveProfile({ cat: { name: "   ", sex: undefined } });
    expect(getCat().name).toBe("Sombra");
  });

  it("tem as aparências que os desenhos têm", () => {
    for (const look of LOOK_IDS) {
      const { gato, gata } = APARENCIAS[look].nome;
      expect(LOOKS[look]).toEqual({ male: gato, female: gata });
    }
  });

  it("tem um ícone do app para cada aparência além da preta", () => {
    const [, icons] = app.expo.plugins.find(
      (plugin) => plugin[0] === "expo-alternate-app-icons",
    ) as [string, { name: string }[]];
    expect(icons.map(({ name }) => name)).toEqual(
      LOOK_IDS.filter((look) => look !== "preto").map(capitalize),
    );
  });

  it("guarda a aparência e a usa ao falar de si", () => {
    saveProfile({ cat: { sex: "female", look: "siames" } });
    expect(getCat()).toMatchObject({
      look: "siames",
      kind: "uma gata siamesa",
    });
    saveProfile({ cat: { look: "roxo" as CatLook } });
    expect(getCat().look).toBe("preto");
  });

  it("usa o artigo certo", () => {
    expect(describeCat({ name: "Tom", sex: "male" }).of).toBe("do Tom");
    expect(describeCat(NINA.cat).the).toBe("a Nina");
    expect(describeCat({ sex: "male" }).the).toBe("a Sombra");
  });

  it("mantém o nome quando a pessoa apaga o que contou de si", () => {
    saveProfile({ name: "Júlia", ...NINA });
    clearProfile();
    expect(getCat().name).toBe("Nina");
  });

  it("responde sem o modelo quem é", () => {
    expect(answerFromProfile("Qual é o seu nome?", NINA)).toBe(
      "Eu sou a Nina.",
    );
    expect(answerFromProfile("Oi, como você se chama?", {})).toBeNull();
    expect(answerFromProfile("Como você se chama?", {})).toBe(
      "Eu sou a Sombra.",
    );
    expect(answerFromProfile("Você é gato ou gata?", NINA)).toBe(
      "Sou uma gata preta.",
    );
    expect(answerFromProfile("Quem é você?", NINA)).toContain(
      "a Nina, uma gata preta",
    );
    expect(answerFromProfile("Qual é o nome do seu dono?", NINA)).toBeNull();
  });

  it("só fala do gato ao modelo quando perguntam dele", () => {
    const ask = (content: string) =>
      withProfile([{ role: "user", content }], NINA).at(-1)?.content;
    expect(ask("Fale de você")).toStartWith("Seu nome é Nina.");
    expect(ask("Me dê uma receita")).toBe("Me dê uma receita");
  });

  it("se apresenta com o nome na conversa por voz", () => {
    expect(toVoiceMessages([])[0].content).toStartWith(
      "Você é a Sombra, um gato preto que",
    );
    saveProfile(NINA);
    expect(toVoiceMessages([])[0].content).toStartWith(
      "Você é a Nina, uma gata preta que",
    );
  });

  it("atende pelo nome novo nos pedidos", () => {
    const call = calledAsSombra("Nina, pesquisa receitas de pão", "Nina");
    expect(webQuery(call)).toBe("receitas de pão");
    expect(calledAsSombra("Ninar um bebê", "Nina")).toBe("Ninar um bebê");
    expect(
      answerFromProfile(calledAsSombra("Oi Nina, qual é o meu nome?", "Nina"), {
        name: "Ju",
      }),
    ).toBe("Seu nome é Ju.");
  });

  it("concorda com o próprio sexo, e não com o da pessoa", () => {
    const say = (text: string) => agreeWith(text, "masculine", "", "female");
    expect(say("Estou muito animado por você. Obrigado!")).toBe(
      "Estou muito animada por você. Obrigada!",
    );
    expect(say("Sou um gato preto.")).toBe("Sou uma gata preta.");
    expect(say("Você está cansado e eu estou pronto(a).")).toBe(
      "Você está cansado e eu estou pronta.",
    );
    expect(say("Você não é obrigado a responder.")).toBe(
      "Você não é obrigado a responder.",
    );
    expect(agreeWith("Estou animado.", "feminine")).toBe("Estou animado.");
  });
});
