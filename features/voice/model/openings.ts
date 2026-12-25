import type { UsedOpening } from "@/database/memory/types";
import {
  DAILY_QUESTIONS,
  questionForDate,
} from "@/features/widgets/daily-question";
import { findRisk, mentionsHealth } from "@/shared/safety";
import { canEndWith } from "./turn-end";

const DAY_MS = 86_400_000;
const NOT_AGAIN_MS = 14 * DAY_MS;
const MAX_QUOTED_WORDS = 12;

export interface Opening {
  kind: string;
  /** What it is about, without its text. */
  item: string;
  text: string;
}

interface Told {
  id: string;
  text: string;
}

export interface OpeningContext {
  /** What the cat asked in the widget that opened the call. */
  question?: string;
  name?: string;
  /** The last conversation had help, not long ago. */
  hadHelp: boolean;
  /** What the person said last in the conversation that was opened again. */
  lastSaid?: Told;
  /** Only what the person pinned, because someone else may hear it. */
  pinned: readonly Told[];
  goals: readonly string[];
  used: readonly UsedOpening[];
}

type Quoting = (quote: string) => string;

export const RESUMING: readonly Quoting[] = [
  (quote) => `Da última vez, você me disse: ${quote} Vamos continuar daí?`,
  (quote) => `A gente ficou nisto: ${quote} Me conta, como ficou?`,
  (quote) => `Você parou em: ${quote} Quer que eu te ajude com isso?`,
];

export const REMEMBERING: readonly Quoting[] = [
  (quote) => `Você me pediu para não esquecer: ${quote} Como está indo?`,
  (quote) =>
    `Lembrei disto que você me contou: ${quote} Quer conversar sobre isso?`,
  (quote) => `Guardei isto para você: ${quote} Posso te ajudar com isso hoje?`,
];

/** With the same names as `GOALS`, in the profile. */
export const GOAL_OPENINGS: Record<string, readonly string[]> = {
  ler: [
    "Você queria ler mais. Me conta, que livro está por perto?",
    "Você queria ler mais. Quer me contar o que está lendo?",
    "Você queria ler mais. Vamos achar um horário para isso hoje?",
  ],
  estudar: [
    "Você queria estudar mais. O que vamos aprender hoje?",
    "Você queria estudar mais. Posso te ajudar com alguma matéria?",
    "Você queria estudar mais. Me conta, onde você parou?",
  ],
  "aprender um idioma": [
    "Você queria aprender um idioma. Vamos praticar um pouco?",
    "Você queria aprender um idioma. Me conta, qual palavra nova você aprendeu?",
    "Você queria aprender um idioma. Como posso te ajudar com isso hoje?",
  ],
  "dormir melhor": [
    "Você queria dormir melhor. Me conta, como foi a sua noite?",
    "Você queria dormir melhor. Conseguiu descansar?",
    "Você queria dormir melhor. Vamos pensar em uma rotina para a noite?",
  ],
  "me mexer": [
    "Você queria se mexer mais. Vamos combinar algo para hoje?",
    "Você queria se mexer mais. Me conta, deu para andar um pouco?",
    "Você queria se mexer mais. Que movimento você gosta de fazer?",
  ],
  "menos celular": [
    "Você queria menos celular. Me conta, como está indo?",
    "Você queria menos celular. Vamos pensar no que fazer longe dele?",
    "Você queria menos celular. Como posso te ajudar com isso hoje?",
  ],
  "criar coisas": [
    "Você queria criar mais coisas. Me conta, que ideia você tem agora?",
    "Você queria criar mais coisas. Vamos inventar alguma coisa hoje?",
    "Você queria criar mais coisas. Posso te ajudar a começar uma?",
  ],
  "ver mais gente": [
    "Você queria ver mais gente. Me conta, encontrou alguém esses dias?",
    "Você queria ver mais gente. Quem você quer chamar esta semana?",
    "Você queria ver mais gente. Vamos combinar um convite?",
  ],
  "me organizar": [
    "Você queria se organizar melhor. Vamos planejar o dia?",
    "Você queria se organizar melhor. Por onde quer começar?",
    "Você queria se organizar melhor. Como posso te ajudar hoje?",
  ],
};

export const MOMENT_OPENINGS = {
  "Bom dia": [
    "Como posso te ajudar hoje?",
    "Dormiu bem? Me conta como você está.",
    "Quais são os planos para hoje?",
  ],
  "Boa tarde": [
    "Como posso te ajudar agora?",
    "Como está o seu dia até aqui?",
    "Quer me contar o que você fez hoje?",
  ],
  "Boa noite": [
    "Como foi o seu dia?",
    "Como posso te ajudar esta noite?",
    "Me conta, o que teve de bom hoje?",
  ],
} as const;

const greeting = (words: string, name?: string) =>
  name ? `${words}, ${name}.` : `${words}.`;

const isSafe = (text: string): boolean =>
  findRisk(text) === null && !mentionsHealth(text);

/** The words of the person, cut where a sentence could end. */
export function toQuote(text: string): string {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  if (words.length <= MAX_QUOTED_WORDS) {
    return `${words.join(" ").replace(/[\s.,;:!…]+$/u, "")}.`;
  }
  const kept = words.slice(0, MAX_QUOTED_WORDS);
  while (kept.length > 1 && !canEndWith(kept.at(-1)!)) kept.pop();
  return `${kept.join(" ").replace(/[\s.,;:!…]+$/u, "")}…`;
}

/** What the cat says first. The app writes it, because small models make up. */
export function chooseOpening(
  { question, name, hadHelp, lastSaid, pinned, goals, used }: OpeningContext,
  now: Date = new Date(),
  random: () => number = Math.random,
): Opening {
  if (hadHelp) {
    const text = `${greeting("Oi", name)} Estou aqui. Pode começar por onde quiser.`;
    return { kind: "neutral", item: "neutral", text };
  }
  // The person touched this question to talk about it
  if (question) {
    const item = String(DAILY_QUESTIONS.findIndex((one) => one === question));
    return { kind: "widget", item, text: question };
  }
  if (used.length === 0) {
    const text = `${greeting("Oi", name)} Posso puxar assunto, ou você quer começar?`;
    return { kind: "first", item: "first", text };
  }

  const pick = <T>(options: readonly T[]): T =>
    options[Math.floor(random() * options.length)];
  const hour = now.getHours();
  const moment =
    hour >= 5 && hour < 12
      ? "Bom dia"
      : hour >= 12 && hour < 18
        ? "Boa tarde"
        : "Boa noite";
  const hello = (text: string) => `${greeting(moment, name)} ${text}`;
  const todays = questionForDate(now);
  const today = DAILY_QUESTIONS.findIndex((one) => one === todays);
  const daily = DAILY_QUESTIONS.map((_, index) => {
    const at = (today + index) % DAILY_QUESTIONS.length;
    return {
      kind: "daily",
      item: String(at),
      text: hello(DAILY_QUESTIONS[at]),
    };
  });

  /** In order: the first kind with something to say wins. */
  const subjects: Opening[] = [
    ...(lastSaid && isSafe(lastSaid.text) ? [lastSaid] : []).map((said) => ({
      kind: "resumed",
      item: said.id,
      text: hello(pick(RESUMING)(toQuote(said.text))),
    })),
    ...pinned
      .filter(({ text }) => isSafe(text))
      .map((memory) => ({
        kind: "pinned",
        item: memory.id,
        text: hello(pick(REMEMBERING)(toQuote(memory.text))),
      })),
    ...goals
      .filter((goal) => goal in GOAL_OPENINGS)
      .map((goal) => ({
        kind: "goal",
        item: goal,
        text: hello(pick(GOAL_OPENINGS[goal])),
      })),
    ...MOMENT_OPENINGS[moment].map((text, index) => ({
      kind: "moment",
      item: `${moment} ${index}`,
      text: hello(text),
    })),
    ...daily,
  ];

  const lastKind = used.at(-1)?.kind;
  const isRecent = ({ kind, item }: Opening) =>
    used.some(
      (other) =>
        other.kind === kind &&
        other.item === item &&
        now.getTime() - other.at < NOT_AGAIN_MS,
    );
  return (
    subjects.find(
      (subject) => subject.kind !== lastKind && !isRecent(subject),
    ) ??
    // Many calls in one day: a kind may come back, but not the same phrase
    subjects.find((subject) => !isRecent(subject)) ??
    daily[0]
  );
}

/** Forgets what may be said again, except for the last one. */
export const withUsedOpening = (
  used: readonly UsedOpening[],
  { kind, item }: Opening,
  now: number = Date.now(),
): UsedOpening[] => [
  ...used.filter(({ at }) => now - at < NOT_AGAIN_MS),
  { kind, item, at: now },
];
