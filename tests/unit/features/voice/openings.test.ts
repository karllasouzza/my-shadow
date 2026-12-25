import {
  chooseOpening,
  GOAL_OPENINGS,
  MOMENT_OPENINGS,
  REMEMBERING,
  RESUMING,
  toQuote,
  withUsedOpening,
  type OpeningContext,
} from "@/features/voice/model/openings";
import { DAILY_QUESTIONS } from "@/features/widgets/daily-question";
import { GOALS } from "@/shared/profile";
import { describe, expect, it } from "bun:test";

const NIGHT = new Date(2026, 11, 25, 21);
const DAY = 86_400_000;
const first = () => 0;
/** The first call of all has its own phrase. */
const USED = [{ kind: "first", item: "first", at: 0 }];
const choose = (context: Partial<OpeningContext>, now = NIGHT) =>
  chooseOpening(
    {
      name: "Karlla",
      hadHelp: false,
      pinned: [],
      goals: [],
      used: USED,
      ...context,
    },
    now,
    first,
  );
const FULL: Partial<OpeningContext> = {
  lastSaid: { id: "m1", text: "Quero voltar a estudar inglês." },
  pinned: [{ id: "p1", text: "Quero ler mais" }],
  goals: ["me organizar"],
};
const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

describe("openings", () => {
  it("segue a ordem dos assuntos (PRO-02)", () => {
    const question = DAILY_QUESTIONS[7];
    expect(choose({ ...FULL, question })).toEqual({
      kind: "widget",
      item: "7",
      text: question,
    });
    expect(choose(FULL).text).toBe(
      "Boa noite, Karlla. Da última vez, você me disse: Quero voltar a estudar inglês. Vamos continuar daí?",
    );
    expect(choose({ ...FULL, lastSaid: undefined }).text).toBe(
      "Boa noite, Karlla. Você me pediu para não esquecer: Quero ler mais. Como está indo?",
    );
    expect(choose({ goals: ["me organizar"] }).kind).toBe("goal");
    expect(choose({}).text).toBe("Boa noite, Karlla. Como foi o seu dia?");
    expect(choose({}, new Date(2026, 11, 25, 8)).text).toBe(
      "Bom dia, Karlla. Como posso te ajudar hoje?",
    );
    expect(choose({}, new Date(2026, 11, 25, 15)).text).toStartWith(
      "Boa tarde",
    );
  });

  it("não repete o tipo da última chamada nem o item de 14 dias (PRO-02)", () => {
    let used = USED;
    const kinds: string[] = [];
    const items: string[] = [];
    for (let call = 0; call < 12; call++) {
      const opening = choose({ ...FULL, used });
      kinds.push(opening.kind);
      items.push(`${opening.kind} ${opening.item}`);
      used = withUsedOpening(used, opening, NIGHT.getTime());
    }
    expect(kinds.slice(0, 5)).toEqual([
      "resumed",
      "pinned",
      "goal",
      "moment",
      "daily",
    ]);
    // Nine calls in a row, and only then does a kind come back
    kinds
      .slice(0, 9)
      .forEach((kind, i) => i && expect(kind).not.toBe(kinds[i - 1]));
    expect(new Set(items).size).toBe(items.length);

    const almost = new Date(NIGHT.getTime() + 14 * DAY - 1);
    const only = { ...FULL, used: used.slice(0, 2) };
    expect(choose(only, almost).kind).not.toBe("resumed");
    const later = new Date(NIGHT.getTime() + 15 * DAY);
    expect(choose({ ...FULL, used }, later).kind).toBe("resumed");
  });

  it("guarda só identificador e data, e esquece o que é antigo (PRO-02)", () => {
    const opening = choose(FULL);
    const now = NIGHT.getTime();
    expect(withUsedOpening(USED, opening, now)).toEqual([
      { kind: "resumed", item: "m1", at: now },
    ]);
  });

  it("tem três frases por assunto, curtas e com uma pergunta (PRO-01, PRO-03)", () => {
    const groups = [
      RESUMING.map((phrase) => phrase("")),
      REMEMBERING.map((phrase) => phrase("")),
      ...GOALS.map((goal) => GOAL_OPENINGS[goal]),
      ...Object.entries(MOMENT_OPENINGS).map(([greeting, texts]) =>
        texts.map((text) => `${greeting}, Karlla. ${text}`),
      ),
      DAILY_QUESTIONS,
    ];
    for (const phrases of groups) {
      expect(phrases.length).toBeGreaterThanOrEqual(3);
      for (const phrase of phrases) {
        const said = phrase.replace(/^(?!Bo[am] )/, "Boa noite, Karlla. ");
        expect([said, countWords(said) <= 18]).toEqual([said, true]);
        expect(phrase.match(/\?/g)).toHaveLength(1);
      }
    }
  });

  it("cita até 12 palavras, sem parar no meio (PRO-03)", () => {
    expect(toQuote("Quero ler mais!")).toBe("Quero ler mais.");
    const quote = toQuote(
      "Eu queria muito voltar a estudar inglês com a minha amiga da faculdade no ano que vem",
    );
    expect(quote).toBe(
      "Eu queria muito voltar a estudar inglês com a minha amiga…",
    );
    expect(countWords(quote)).toBeLessThanOrEqual(12);
  });

  it("nunca abre com risco, doença ou remédio (PRO-04)", () => {
    for (const text of [
      "Não quero mais viver.",
      "Minha mãe está com câncer.",
      "Preciso tomar o remédio às oito.",
    ]) {
      const said = { id: "x", text };
      const opening = choose({ lastSaid: said, pinned: [said] });
      expect([text, opening.kind]).toEqual([text, "moment"]);
    }
  });

  it("é neutra depois de uma ajuda recente (PRO-04)", () => {
    const text = "Oi, Karlla. Estou aqui. Pode começar por onde quiser.";
    expect(choose({ ...FULL, hadHelp: true }).text).toBe(text);
    const question = DAILY_QUESTIONS[0];
    expect(choose({ question, hadHelp: true }).text).toBe(text);
  });

  it("pergunta quem começa na primeira chamada de todas", () => {
    expect(choose({ ...FULL, used: [] }).text).toBe(
      "Oi, Karlla. Posso puxar assunto, ou você quer começar?",
    );
    expect(choose({ name: undefined, used: [] }).text).toStartWith("Oi. ");
  });
});
