import type { Profile, Treatment } from "@/database/profile/types";
import { normalize } from "@/shared/memory/text";
import { describeCat } from "./cat";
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

export const capitalize = (text: string) =>
  text[0].toUpperCase() + text.slice(1);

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

/** "me fale de você", "você gosta de leite?": it asks about the cat itself. */
const ABOUT_THE_CAT =
  /\b(quem e voce|seu nome|teu nome|se apresent\w*|(fal\w*|cont\w*) (mais )?(sobre|de) voce|voce (e|gosta|tem|sonha|come|dorme|mia|nasceu|sabe miar)|gat[oa]s?)\b/;

/** The other answers go only with a message they may help with. */
function relatedAnswers(profile: Profile, message: string): string | null {
  const words = normalize(message);
  const { occupation, goals, cat } = profile;
  const lines = [
    occupation && ABOUT_WORK.test(words) && `- O que faz: ${occupation}`,
    goals?.length &&
      ASKS_FOR_IDEAS.test(words) &&
      `- Quer mais na vida: ${goals.join(", ")}`,
  ].filter(Boolean);
  const related =
    lines.length > 0 &&
    `Sobre quem escreve. Ignore se não ajudar:\n${lines.join("\n")}`;
  // In every prompt, the small models mixed up the cat and the person
  const { name, kind } = describeCat(cat);
  const itself =
    cat && ABOUT_THE_CAT.test(words) && `Seu nome é ${name}. Você é ${kind}.`;
  return [itself, related].filter(Boolean).join("\n\n") || null;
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

const ASKS_CAT_NAME =
  /^(e )?(qual (e )?(o )?(seu|teu) nome|(o )?(seu|teu) nome e qual|como (e que )?(voce|vc|tu) se chama)( mesmo)?$/;
const ASKS_WHO = /^(e )?(quem (e|eh) (voce|vc)|se apresente|quem ta falando)$/;
const ASKS_CAT_SEX =
  /^(e )?(voce|vc) (e|eh) (um |uma )?(gato|gata|macho|femea|menino|menina)( ou (um |uma )?(gato|gata|macho|femea|menino|menina))?$/;

function answerAboutCat(words: string, profile: Profile): string | null {
  const { the, kind } = describeCat(profile.cat);
  if (ASKS_CAT_NAME.test(words)) return `Eu sou ${the}.`;
  if (ASKS_CAT_SEX.test(words)) return `Sou ${kind}.`;
  if (ASKS_WHO.test(words)) {
    return `Eu sou ${the}, ${kind}. Converso com você por uma IA que roda neste celular.`;
  }
  return null;
}

/**
 * Answers the questions about what the person told. The small models read "a
 * usuária se chama Júlia" and still answered "meu nome é Sócrates".
 */
export function answerFromProfile(
  message: string,
  profile: Profile = getProfile(),
): string | null {
  const words = normalize(message).replace(/^((oi|ola|ei) )?sombra /, "");
  if (ASKS_NAME.test(words)) {
    return profile.name
      ? `Seu nome é ${profile.name}.`
      : `Você ainda não me contou. Dá para contar em O que ${describeCat(profile.cat).the} sabe, em Sobre você.`;
  }
  if (ASKS_OCCUPATION.test(words) && profile.occupation) {
    return `Você me contou assim: “${profile.occupation}”.`;
  }
  return answerAboutCat(words, profile);
}
