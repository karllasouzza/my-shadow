import type { Profile, Treatment } from "@/database/profile/types";
import { normalize } from "@/shared/memory/text";
import { getProfile } from "./store";

interface PromptMessage {
  role: string;
  content: string;
}

const PERSON: Record<Treatment, { who: string; how: string }> = {
  feminine: { who: "a usuária", how: "no feminino" },
  masculine: { who: "o usuário", how: "no masculino" },
  neutral: {
    who: "a pessoa",
    how: "sem usar palavras no masculino ou no feminino",
  },
};

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

/**
 * The start of every conversation. It carries only the name and how to speak:
 * with the occupation in it, the small models began to answer "sou enfermeira".
 */
export function profilePrompt({ name, treatment }: Profile): string | null {
  if (!name && !treatment) return null;
  const { who, how } = PERSON[treatment ?? "neutral"];
  return [
    name && `${capitalize(who)} se chama ${name}.`,
    treatment && `Trate ${who} por você, ${how}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

// Both read normalized text: lower case, no accents, no punctuation.
const ABOUT_WORK =
  /\b(trabalh\w*|empreg\w*|profissao|profissional|carreira|chefe|plantao|turno|expediente|faculdade|estud\w*)\b/;
const ASKS_FOR_IDEAS =
  /\b(sugest\w*|sugir\w*|suger\w*|dicas?|ideias?|metas?|objetivos?|habitos?|o que (eu )?(faco|fazer|posso fazer)|planej\w*|meu (dia|tempo)|tempo livre)\b/;

/** The other answers go only with a message they may help with. */
function relatedAnswers(profile: Profile, message: string): string | null {
  const words = normalize(message);
  const { occupation, goals } = profile;
  const lines = [
    occupation && ABOUT_WORK.test(words) && `- O que faz: ${occupation}`,
    goals?.length &&
      ASKS_FOR_IDEAS.test(words) &&
      `- Quer mais na vida: ${goals.join(", ")}`,
  ].filter(Boolean);
  if (lines.length === 0) return null;
  return `Sobre quem escreve. Ignore se não ajudar:\n${lines.join("\n")}`;
}

type SystemMessage = { role: "system"; content: string };

/** The conversation as it opens every prompt, always the same. */
export function startWithProfile<T extends PromptMessage>(
  messages: readonly T[],
  profile: Profile = getProfile(),
): (T | SystemMessage)[] {
  const start = profilePrompt(profile);
  if (!start) return [...messages];
  const [first, ...rest] = messages;
  return first?.role === "system"
    ? [{ ...first, content: `${first.content}\n\n${start}` }, ...rest]
    : [{ role: "system", content: start }, ...messages];
}

/**
 * The prompt for the last message. Like the memories, what is only about this
 * message goes next to it, so the model does not read everything again.
 */
export function withProfile<T extends PromptMessage>(
  messages: readonly T[],
  profile: Profile = getProfile(),
): (T | SystemMessage)[] {
  const next = [...messages];
  const last = messages.findLastIndex(({ role }) => role === "user");
  const related = last < 0 ? null : relatedAnswers(profile, next[last].content);
  if (related) {
    next[last] = {
      ...next[last],
      content: `${related}\n\n${next[last].content}`,
    };
  }
  return startWithProfile(next, profile);
}

const ASKS_NAME =
  /^(sombra )?(voce (sabe|lembra) )?(qual (e )?(o )?meu nome|como (e que )?eu (me )?chamo|como e (o )?meu nome)( mesmo)?$/;
const ASKS_OCCUPATION =
  /^(sombra )?(voce (sabe|lembra) )?(com o que|em que|no que|onde|o que) (e que )?eu (trabalho|faco da vida)( mesmo)?$/;

/**
 * Answers the questions about what the person told. The small models read "a
 * usuária se chama Júlia" and still answered "meu nome é Sócrates".
 */
export function answerFromProfile(
  message: string,
  profile: Profile = getProfile(),
): string | null {
  const words = normalize(message);
  if (ASKS_NAME.test(words)) {
    return profile.name
      ? `Seu nome é ${profile.name}.`
      : "Você ainda não me contou. Dá para contar em O que a Sombra sabe, em Sobre você.";
  }
  if (ASKS_OCCUPATION.test(words) && profile.occupation) {
    return `Você me contou assim: “${profile.occupation}”.`;
  }
  return null;
}
