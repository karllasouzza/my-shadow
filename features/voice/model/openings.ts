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
  (quote) => `Você parou em: ${quote} Continua daí?`,
  (quote) => `Da última vez, você me disse: ${quote} Quer seguir desse ponto?`,
  (quote) => `A gente ficou nisto: ${quote} O que aconteceu depois?`,
];

export const REMEMBERING: readonly Quoting[] = [
  (quote) => `Você me pediu para não esquecer: ${quote} Como isso está hoje?`,
  (quote) =>
    `Guardei isto que você me contou: ${quote} O que mudou de lá para cá?`,
  (quote) => `Lembrei de uma coisa sua: ${quote} Quer falar sobre isso?`,
];

/** With the same names as `GOALS`, in the profile. */
export const GOAL_OPENINGS: Record<string, readonly string[]> = {
  ler: [
    "Você queria ler mais. Que livro está por perto agora?",
    "Você queria ler mais. O que você leu por último?",
    "Você queria ler mais. Em que hora do dia caberia uma página?",
  ],
  estudar: [
    "Você queria estudar mais. O que dá vontade de aprender primeiro?",
    "Você queria estudar mais. Onde foi que você parou?",
    "Você queria estudar mais. O que costuma atrapalhar?",
  ],
  "aprender um idioma": [
    "Você queria aprender um idioma. Que palavra nova ficou na cabeça?",
    "Você queria aprender um idioma. Com quem você gostaria de conversar nele?",
    "Você queria aprender um idioma. O que você já consegue dizer?",
  ],
  "dormir melhor": [
    "Você queria dormir melhor. Como foi a noite passada?",
    "Você queria dormir melhor. O que você faz na última hora do dia?",
    "Você queria dormir melhor. O que tem ficado na cabeça antes de deitar?",
  ],
  "me mexer": [
    "Você queria se mexer mais. Que movimento dá prazer de verdade?",
    "Você queria se mexer mais. Aonde daria para ir a pé hoje?",
    "Você queria se mexer mais. Qual foi a última vez que deu certo?",
  ],
  "menos celular": [
    "Você queria menos celular. Em que momento ele mais puxa você?",
    "Você queria menos celular. O que você faria com uma hora livre dele?",
    "Você queria menos celular. Onde ele poderia ficar de noite?",
  ],
  "criar coisas": [
    "Você queria criar mais coisas. Que ideia está esperando a vez dela?",
    "Você queria criar mais coisas. O que você fez por último com as mãos?",
    "Você queria criar mais coisas. O que falta para começar uma pequena?",
  ],
  "ver mais gente": [
    "Você queria ver mais gente. Quem você gostaria de encontrar esta semana?",
    "Você queria ver mais gente. Com quem a conversa sempre rende?",
    "Você queria ver mais gente. Quem você não vê faz tempo?",
  ],
  "me organizar": [
    "Você queria se organizar melhor. O que ficou mais solto esta semana?",
    "Você queria se organizar melhor. O que sairia da lista primeiro?",
    "Você queria se organizar melhor. Que parte do dia mais escapa?",
  ],
};

export const MOMENT_OPENINGS = {
  "Bom dia": [
    "O que você quer que aconteça hoje?",
    "Com que vontade você acordou?",
    "Qual vai ser a melhor parte do dia?",
  ],
  "Boa tarde": [
    "Como o dia está indo até aqui?",
    "O que já deu para resolver hoje?",
    "O que ainda falta para o dia valer?",
  ],
  "Boa noite": [
    "Que parte do dia ainda está na sua cabeça?",
    "O que foi bom hoje, mesmo que pequeno?",
    "O que pode ficar para amanhã?",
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
  const todays = questionForDate(now);
  const today = DAILY_QUESTIONS.findIndex((one) => one === todays);
  const daily = DAILY_QUESTIONS.map((_, index) => {
    const at = (today + index) % DAILY_QUESTIONS.length;
    return { kind: "daily", item: String(at), text: DAILY_QUESTIONS[at] };
  });

  /** In order: the first kind with something to say wins. */
  const subjects: Opening[] = [
    ...(lastSaid && isSafe(lastSaid.text) ? [lastSaid] : []).map((said) => ({
      kind: "resumed",
      item: said.id,
      text: pick(RESUMING)(toQuote(said.text)),
    })),
    ...pinned
      .filter(({ text }) => isSafe(text))
      .map((memory) => ({
        kind: "pinned",
        item: memory.id,
        text: pick(REMEMBERING)(toQuote(memory.text)),
      })),
    ...goals
      .filter((goal) => goal in GOAL_OPENINGS)
      .map((goal) => ({
        kind: "goal",
        item: goal,
        text: pick(GOAL_OPENINGS[goal]),
      })),
    ...MOMENT_OPENINGS[moment].map((text, index) => ({
      kind: "moment",
      item: `${moment} ${index}`,
      text: `${greeting(moment, name)} ${text}`,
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
