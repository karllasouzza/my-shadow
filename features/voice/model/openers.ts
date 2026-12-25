/** What the cat may say at once, while the answer is still being made. */
export type OpenerKind = "question" | "statement" | "search";

const OPENERS: Record<OpenerKind, readonly string[]> = {
  question: ["Deixa eu ver…", "Hum, deixa eu pensar…", "Olha…"],
  // Neutral, because the person may have told something sad
  statement: ["Hum…", "Uhum…"],
  search: ["Vou procurar…", "Deixa eu procurar…"],
};

/** One of each kind comes first, so that all of them have one early. */
export const OPENERS_IN_ORDER: readonly string[] = [0, 1, 2].flatMap((index) =>
  Object.values(OPENERS).flatMap((openers) => openers[index] ?? []),
);

/** Nobody thinks before answering these. */
const NO_OPENER =
  /^(oi+|ol[aá]|opa|e a[ií]|bom dia|boa (tarde|noite)|tchau|at[eé] (logo|mais|amanh[aã])|valeu|(muito )?obrigad[oa])(?!\p{L})/iu;
const QUESTION =
  /\?["”»)]*$|^((e|mas|ent[aã]o),? )?(o que|que|qual|quais|quem|quando|onde|como|quantos?|quantas?|por ?qu[eê]|ser[aá])(?!\p{L})/iu;

/** Null when an opener would sound out of place. */
export function openerKind(text: string): OpenerKind | null {
  const said = text.trim();
  if (!said || NO_OPENER.test(said)) return null;
  return QUESTION.test(said) ? "question" : "statement";
}

/** Picks one that has its sound ready, and never the same twice in a row. */
export function createOpeners(
  isReady: (opener: string) => boolean,
  random: () => number = Math.random,
) {
  let last = "";
  return (kind: OpenerKind): string | null => {
    const options = OPENERS[kind].filter(
      (opener) => opener !== last && isReady(opener),
    );
    if (options.length === 0) return null;
    last = options[Math.floor(random() * options.length)];
    return last;
  };
}
