/** Said while the story is written, because it is only read when complete. */
export const STORY_OPENING =
  "Estou formulando a história primeiro. Já começo a contar.";

const STORY =
  /\b(historia|historinha|conto|continho|fabula|lenda|causo|aventura)s?\b/;
const REQUEST =
  /\b(cont[ae]r?|continu[ae]r?|invent[ae]r?|invente|cri[ae]r?|escrev[ae]r?|escreve|narr[ae]r?|fa[zc]a?|fazer|le|leia|ler|quero ouvir)\b/;
const ANOTHER = /\b(cont[ae]|invent[ae]) (mais uma|(uma )?outra)\b/;
/** The person wants to tell theirs, not to hear one. */
const THEIR_OWN = /\b(te|lhe) (contar|falar)\b|\bcontar (pra|para) (voce|ti)\b/;

export function asksForStory(text: string): boolean {
  const clean = text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (THEIR_OWN.test(clean)) return false;
  return ANOTHER.test(clean) || (STORY.test(clean) && REQUEST.test(clean));
}
