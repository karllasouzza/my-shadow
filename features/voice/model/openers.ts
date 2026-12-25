/** What the cat may say while there is no answer yet. */
export type OpenerKind = "think" | "search" | "work";

/** They say what she is doing: sounds such as "hum" seemed fake (Karlla). */
const OPENERS: Record<OpenerKind, readonly string[]> = {
  think: ["Estou pensando, um segundo…", "Só um instante, estou pensando…"],
  search: ["Estou procurando, um segundo…", "Estou pesquisando isso…"],
  work: ["Estou trabalhando nisso…", "Um segundo, estou escrevendo…"],
};

/** One of each kind comes first, so that all of them have one early. */
export const OPENERS_IN_ORDER: readonly string[] = [0, 1].flatMap((index) =>
  Object.values(OPENERS).flatMap((openers) => openers[index] ?? []),
);

/** Nobody thinks before answering these. */
const NO_OPENER =
  /^(oi+|ol[aá]|opa|e a[ií]|bom dia|boa (tarde|noite)|tchau|at[eé] (logo|mais|amanh[aã])|valeu|(muito )?obrigad[oa])(?!\p{L})/iu;

/** Whether it makes sense to say that the cat is thinking about `text`. */
export const isWorthThinking = (text: string): boolean =>
  !NO_OPENER.test(text.trim());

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
