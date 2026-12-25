import type { Profile } from "@/database/profile/types";
import { getMemoryStatus, listMemories } from "@/shared/memory/store";
import { normalize } from "@/shared/memory/text";
import { describeCat } from "./cat";
import { getProfile } from "./store";

/**
 * Words that may stand around a question without changing it: "então, me diz de
 * novo qual é o meu nome". With any other word, as in "qual é o meu nome em
 * japonês?", the question is another one and the model answers.
 */
const FILLERS = new Set(
  `sombra oi ola ei opa bom boa dia tarde noite a o as os e eh ah hum entao mas
  nao sim ai ne hein agora ainda ja mesmo novo favor por de do da pra mim me te
  eu voce vc tu se que qual quais sao como quem oq algo alguma coisa tudo
  sabe saber lembra lembrar esqueceu esqueci diz diga dizer fala fale falar
  conta conte contar responde responda pode poderia consegue quero queria
  perguntei pergunto perguntando falei disse contei tem certeza real verdade
  minha meu`.split(/\s+/),
);

/** `core` is the question itself, and only fillers may be around it. */
const asks = (words: string, core: RegExp): boolean =>
  core.test(words) &&
  words
    .replace(core, " ")
    .replace(/\bpara mim\b/, " ")
    .split(" ")
    .every((word) => !word || FILLERS.has(word));

// All read normalized text: lower case, no accents, no punctuation.
const NAME =
  /\b(meu (proprio )?nome|nome d[oa] usuari[oa]|como (e )?(que )?(eu )?(me )?chamo|com quem (e que )?(voce|vc) (esta|ta) (falando|conversando))\b/;
/** "Meu nome é…" cut by the microphone, and "não fala meu nome". */
const NOT_ABOUT_NAME = /^((o )?meu nome e|nao (me )?(fal|dig|diz|cont)\w* .*)$/;
const OCCUPATION =
  /\b((com o que|em que|no que|do que|onde|o que) (e )?(que )?eu (trabalho|faco da vida)|qual (que )?(e )?(a |o )?(minha (profissao|ocupacao)|meu trabalho)|(sabe|lembra) (d?a )?minha (profissao|ocupacao))\b/;
const GOALS =
  /\b((quais (que )?(sao )?(os |as )?|(sabe|lembra) (d?[oa]s )?)(meus objetivos|minhas metas)|o que (e que )?eu quero mais na (minha )?vida)\b/;
const ABOUT_PERSON =
  /\b((sabe|lembra|conhece|guardou) ((tudo|algo|alguma coisa) )?(sobre|de|a respeito de) mim|quem (e que |que )?(sou eu|eu sou)|(voce|vc) me conhece)\b/;

const ASKS_CAT_NAME =
  /^(e )?(qual (e )?(o )?(seu|teu) nome|(o )?(seu|teu) nome e qual|como (e que )?(voce|vc|tu) se chama)( mesmo)?$/;
const ASKS_WHO =
  /^(e )?(quem (e|eh) (voce|vc)|se apresente|quem ta falando|com quem (e que )?eu (estou|to) (falando|conversando))$/;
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

const MAX_MEMORIES_SAID = 3;

const inWords = (list: readonly string[]): string =>
  list.length < 2
    ? list.join("")
    : `${list.slice(0, -1).join(", ")} e ${list.at(-1)}`;

const quoted = (text: string): string => `“${text.replace(/\s+/g, " ")}”`;

/** What the app keeps about the person, in their words, also to be heard. */
function tellWhatIsKnown(profile: Profile, notTold: string): string {
  const { name, occupation, goals } = profile;
  const memories = getMemoryStatus() === "on" ? listMemories() : [];
  const said = memories
    .slice(0, MAX_MEMORIES_SAID)
    .map(({ text }) => quoted(text));
  const known = [
    name && `Você se chama ${name}.`,
    occupation && `Sobre o que faz, você me contou: ${quoted(occupation)}.`,
    goals?.length && `Você quer mais disto na vida: ${inWords(goals)}.`,
    said.length > 0 &&
      `Você também me pediu para lembrar: ${inWords(said)}${memories.length > said.length ? ", entre outras lembranças" : ""}.`,
  ].filter(Boolean);
  return known.length > 0 ? known.join(" ") : notTold;
}

/**
 * Answers the questions about what the person told. The small models read "a
 * usuária se chama Júlia" and still answered "meu nome é Sócrates".
 */
export function answerFromProfile(
  message: string,
  profile: Profile = getProfile(),
): string | null {
  const text = normalize(message);
  const { name, occupation, goals } = profile;
  const notTold = `Você ainda não me contou. Dá para contar em O que ${describeCat(profile.cat).the} sabe, em Sobre você.`;

  if (asks(text, NAME) && !NOT_ABOUT_NAME.test(text)) {
    return name ? `Seu nome é ${name}.` : notTold;
  }
  if (asks(text, OCCUPATION)) {
    return occupation
      ? `Você me contou assim: ${quoted(occupation)}.`
      : notTold;
  }
  if (asks(text, GOALS)) {
    return goals?.length
      ? `Você quer mais disto na vida: ${inWords(goals)}.`
      : notTold;
  }
  if (asks(text, ABOUT_PERSON)) return tellWhatIsKnown(profile, notTold);
  return answerAboutCat(text.replace(/^((oi|ola|ei) )?sombra /, ""), profile);
}
