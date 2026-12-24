import type { Message } from "@/shared/ai/text-generation";

/** Said while the story is written, because it is only read when complete. */
export const STORY_OPENING =
  "Estou formulando a história primeiro. Já começo a contar.";

const STORY =
  "(historia|historinha|conto|continho|fabula|lenda|causo|aventura)s?";
/** What may come between the verb and the story: "me conta, por favor, uma". */
const BETWEEN =
  "((me|pra|para|mim|gente|voce|eu|nos|a|o|as|os|ai|la|agora|por|favor|mais|so|entao|essa|esse|aquela|aquele|minha|sua|nossa|de|da) )*((uma?|umas|uns|outr[ao]s?|algum|alguma) )?(\\w+ )?";
const ORDER =
  "(cont[ae]|continu[ae]|invent[ae]|cri[ae]|escrev[ae]|narr[ae]|faz|faca|leia|le)";
const ASK =
  "(pode(ria)?|consegue|sabe|vamos|da pra|da para|bora) (me |nos |voce )*(contar|continuar|inventar|criar|escrever|narrar|fazer|ler)";
const WANT = "(quero|queria|gostaria de) ((ouvir|escutar|que) )?";

const REQUESTS = [
  // Not "ela conta uma história", about someone else
  new RegExp(`(?<!\\b(ela|ele|que|quem) )\\b${ORDER} ${BETWEEN}${STORY}\\b`),
  new RegExp(`\\b${ASK} ${BETWEEN}${STORY}\\b`),
  new RegExp(`\\b${WANT}(mais )?(uma?|outr[ao]) (\\w+ )?${STORY}\\b`),
  /\b(cont[ae]|invent[ae]) (mais uma|(uma )?outra)\b/,
];
/** Enough only right after a story. */
const MORE =
  /^((entao|ai|por favor|sombra|sim|isso|e) )*((pode )?continu(a|e|ar)|(me )?cont[ae] mais|mais|quero mais|e depois|o que aconteceu depois)( (por favor|ai|sombra|vai|um pouco|a contar|contando))*$/;
/** The person wants to tell theirs, not to hear one. */
const THEIR_OWN =
  /\b(te|lhe) (contar|falar)\b|\bcontar ((uma?|minha) (\w+ )?)?(\w+ )?(pra|para) (voce|ti)\b/;

export function asksForStory(text: string, isAfterStory = false): boolean {
  const clean = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  if (THEIR_OWN.test(clean)) return false;
  return (
    REQUESTS.some((request) => request.test(clean)) ||
    (isAfterStory && MORE.test(clean))
  );
}

export const continuesStory = (request: string, isAfterStory = false) =>
  /\bcontinu/i.test(request) ||
  (isAfterStory && !/\b(uma?|outra)\b/i.test(request));

/** Whether a document holds a story, by the title that `storyTitle` gives. */
export const isStoryTitle = (title: string) =>
  /^(hist[oó]ri|cont(o|inho)\b|f[aá]bula|lenda|causo|aventura)/i.test(title);

/** "Me conta uma história de um gato." becomes "História de um gato". */
export function storyTitle(request: string): string {
  const subject =
    /\b(hist[oó]ri(?:a|nha)|cont(?:o|inho)|f[aá]bula|lenda|causo|aventura)\s+((?:d[eoa]s?|sobre|com|em que|n[oa])\s[^.!?,;]+)/i.exec(
      request,
    );
  if (!subject) return "História";
  const [, kind, about] = subject;
  return `${kind[0].toUpperCase()}${kind.slice(1).toLowerCase()} ${about.trim()}`;
}

const STORY_STYLE =
  "Você escreve histórias em português do Brasil, com frases simples e um narrador que conta o que acontece. Escreva só a história, sem título, sem listas e sem comentários.";

/**
 * With the instructions of the conversation, which ask for short answers and
 * give the model a character, small models write two sentences and stop.
 */
export function toStoryMessages(
  request: string,
  /** The end of the story to continue. */
  previous?: string,
): Message[] {
  return [
    { role: "system", content: STORY_STYLE },
    ...(previous
      ? [
          { role: "user" as const, content: "Me conte uma história." },
          { role: "assistant" as const, content: previous },
        ]
      : []),
    {
      role: "user",
      content: `${request} Escreva uma história completa, com começo, meio e fim, em seis parágrafos.`,
    },
  ];
}

const MIN_REPEATED_LENGTH = 40;

/** Where the text starts to repeat itself, or null. Small models get stuck. */
export function findRepetition(text: string): number | null {
  const seen = new Set<string>();
  for (const { 0: sentence, index } of text.matchAll(/[^.!?\n]+[.!?\n]/g)) {
    const clean = sentence.trim();
    if (clean.length < MIN_REPEATED_LENGTH) continue;
    if (seen.has(clean)) return index;
    seen.add(clean);
  }
  return null;
}
