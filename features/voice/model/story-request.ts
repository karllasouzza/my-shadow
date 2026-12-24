import type { Message } from "@/shared/ai/text-generation";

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

export const continuesStory = (request: string) => /\bcontinu/i.test(request);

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
  lastAnswer?: string,
): Message[] {
  const previous = continuesStory(request) && lastAnswer;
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
