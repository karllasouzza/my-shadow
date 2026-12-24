export const DAILY_QUESTIONS = [
  "O que você vem adiando?",
  "O que te irritou hoje, e por quê?",
  "Do que você sente falta?",
  "O que você faria se ninguém olhasse?",
  "Que elogio você não consegue aceitar?",
  "O que você quer aprender este mês?",
  "Quando foi a última vez que você se orgulhou?",
  "Que conversa você está evitando?",
  "O que te dá energia de verdade?",
  "O que você esconde até de você?",
  "Que hábito te faz bem e sumiu?",
  "O que você admira em alguém próximo?",
  "Qual medo está decidindo por você?",
  "O que hoje merece ser celebrado?",
] as const;

const DAY_MS = 86_400_000;

/** The same question all day long, a different one tomorrow. */
export function questionForDate(date: Date): string {
  const day = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS,
  );
  return DAILY_QUESTIONS[day % DAILY_QUESTIONS.length];
}
