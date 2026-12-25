import {
  asksForQuiet,
  asksForTopics,
} from "@/features/voice/model/interruption";
import {
  ANY_TOPIC_QUESTIONS,
  firstWait,
  invitesQuestion,
  NudgePlan,
  pickUnsaid,
  PRESENCE,
  REMEMBERED_NUDGES,
  withQuestionHint,
} from "@/features/voice/model/proactive";
import { SentenceReader } from "@/features/voice/model/speech-text";
import { describe, expect, it } from "bun:test";

const words = (text: string) => text.split(/\s+/).length;
const DAY = 86_400_000;

describe("proactive", () => {
  it("pergunta em 10 s, fica presente 12 s depois e se cala (PRO-11, PRO-12, PRO-13)", () => {
    const plan = new NudgePlan(10_000);
    plan.answered(0);
    expect(plan.next(true)).toEqual({ kind: "question", afterMs: 10_000 });
    plan.said("question");
    plan.asked(0);
    expect(plan.next(true)).toEqual({ kind: "presence", afterMs: 12_000 });
    plan.said("presence");
    expect(plan.next(true)).toBeNull();
    // Only a word of the person starts it over
    plan.answered(60_000);
    expect(plan.next(true)).not.toBeNull();
  });

  it("depois da abertura sem resposta, só diz que está presente (PRO-13)", () => {
    const plan = new NudgePlan(10_000);
    plan.said("opening");
    expect(plan.next(true)).toEqual({ kind: "presence", afterMs: 10_000 });
    plan.said("presence");
    expect(plan.next(true)).toBeNull();
  });

  it("não pergunta sobre uma história ou tarefa", () => {
    const plan = new NudgePlan(10_000);
    expect(plan.next(false)).toEqual({ kind: "presence", afterMs: 10_000 });
    plan.said("presence");
    expect(plan.next(false)).toBeNull();
  });

  it("espera 20 s, com uma fala só, até a pessoa responder a uma (PRO-14)", () => {
    const reluctant = { kind: "question", afterMs: 20_000 } as const;
    const ignored = new NudgePlan(10_000);
    ignored.said("question");
    ignored.asked(0);
    expect(ignored.answered(13_000)).toBe("ignored");
    expect(ignored.next(true)).toEqual(reluctant);
    ignored.said("question");
    expect(ignored.next(true)).toBeNull();
    ignored.asked(50_000);
    expect(ignored.answered(55_000)).toBe("answered");
    expect(ignored.next(true)?.afterMs).toBe(10_000);

    const cut = new NudgePlan(10_000);
    cut.said("question");
    // The answer to what they said may begin before the cut is known
    expect(cut.answered(1_000)).toBeNull();
    cut.cut();
    expect(cut.next(true)).toEqual(reluctant);

    // Without a topic, talking after the presence is an answer too
    cut.said("presence");
    cut.answered(40_000);
    expect(cut.next(false)?.afterMs).toBe(10_000);

    const present = new NudgePlan(10_000);
    present.said("question");
    present.asked(0);
    present.said("presence");
    expect(present.answered(14_000)).toBe("ignored");
  });

  it("espera 15 s para quem corta mais de 30% depois de uma semana (PRO-22)", () => {
    const counts = { since: 0, answered: 5, ignored: 1, cut: 4 };
    expect(firstWait(undefined)).toBe(10_000);
    expect(firstWait(counts, 6 * DAY)).toBe(10_000);
    expect(firstWait(counts, 8 * DAY)).toBe(15_000);
    expect(firstWait({ ...counts, cut: 2 }, 8 * DAY)).toBe(10_000);
  });

  it("tem frases curtas, sem repetir as últimas 10 (PRO-17, PRO-18)", () => {
    for (const question of ANY_TOPIC_QUESTIONS) {
      expect(words(question)).toBeWithin(4, 19);
      expect(question.match(/\?/g)).toHaveLength(1);
    }
    expect(ANY_TOPIC_QUESTIONS.length).toBeGreaterThan(REMEMBERED_NUDGES);
    const recent = ANY_TOPIC_QUESTIONS.slice(0, REMEMBERED_NUDGES);
    expect(pickUnsaid(ANY_TOPIC_QUESTIONS, recent)).toBe(
      ANY_TOPIC_QUESTIONS[REMEMBERED_NUDGES],
    );
    for (const phrase of PRESENCE) {
      // More than one piece would not be ready in time
      expect(new SentenceReader().finish(phrase)).toEqual([phrase]);
    }
  });

  it("pede uma pergunta em duas de cada três respostas (PRO-20)", () => {
    const hinted = [0, 1, 2, 3, 4, 5].map(
      (count) => withQuestionHint("Oi", count) !== "Oi",
    );
    expect(hinted).toEqual([true, true, false, true, true, false]);
    expect(withQuestionHint("Oi", 0)).toContain(
      "Responda e termine com uma pergunta curta sobre isso",
    );
  });

  it("não devolve pergunta a quem pede algo ou se despede (PRO-20)", () => {
    for (const text of [
      "Queria voltar a estudar inglês, mas sempre deixo para depois.",
      "Briguei com a minha irmã no almoço.",
      "Não sei se aceito a proposta.",
      "Hoje foi um dia longo.",
    ]) {
      expect([text, invitesQuestion(text)]).toEqual([text, true]);
    }
    for (const text of [
      "Qual é a capital da França?",
      "Me explica o que é inflação.",
      "Tchau, Sombra.",
      "Vou dormir.",
      "Obrigada!",
      "Oi",
      "Então boa noite.",
    ]) {
      expect([text, invitesQuestion(text)]).toEqual([text, false]);
    }
  });

  it("entende quando a pessoa pede silêncio ou assunto (PRO-15)", () => {
    for (const text of [
      "Fica quieta.",
      "Sombra, fica quieta um pouco, por favor.",
      "Só escuta.",
      "Agora só me escuta.",
      "Deixa eu pensar.",
      "Deixa eu pensar um minutinho.",
      "Espera, deixa eu pensar um pouco.",
      "Fica quietinha.",
      "Fica quieta por enquanto.",
      "Fique em silêncio",
    ]) {
      expect([text, asksForQuiet(text)]).toEqual([text, true]);
    }
    for (const text of [
      "Meu filho fica quieto na escola.",
      "Deixa eu pensar no que comprar para o jantar.",
      "Ela só escuta música alta.",
    ]) {
      expect([text, asksForQuiet(text)]).toEqual([text, false]);
    }
    for (const text of [
      "Pode falar.",
      "Puxa assunto",
      "Volta a conversar comigo",
    ])
      expect([text, asksForTopics(text)]).toEqual([text, true]);
    expect(asksForTopics("Preciso falar com o meu chefe.")).toBe(false);
  });
});
