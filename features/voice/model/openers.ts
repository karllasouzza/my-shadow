/** What the cat may say at once, while the answer is still being made. */
export type OpenerKind = "quick" | "slow" | "search" | "work";

/** They say what she is doing: sounds such as "hum" seemed fake (Karlla). */
const OPENERS: Record<OpenerKind, readonly string[]> = {
  quick: ["Estou pensando…", "Um segundo…", "Só um instante…"],
  // The answer takes longer than these
  slow: ["Estou pensando, um segundo…", "Um segundo, estou pensando nisso…"],
  search: ["Estou procurando, um segundo…", "Estou pesquisando isso…"],
  work: ["Estou trabalhando nisso…", "Um segundo, estou escrevendo…"],
};

/** One of each kind comes first, so that all of them have one early. */
export const OPENERS_IN_ORDER: readonly string[] = [0, 1, 2].flatMap((index) =>
  Object.values(OPENERS).flatMap((openers) => openers[index] ?? []),
);

/** Nobody thinks before answering these. */
const NO_OPENER =
  /^(oi+|ol[aá]|opa|e a[ií]|bom dia|boa (tarde|noite)|tchau|at[eé] (logo|mais|amanh[aã])|valeu|(muito )?obrigad[oa])(?!\p{L})/iu;
/** Reading the end of a long conversation takes about a second more. */
const LONG_CONVERSATION_LETTERS = 2_000;

/** `letters` is the size of the conversation. Null when it needs no opener. */
export function openerKind(text: string, letters: number): OpenerKind | null {
  const said = text.trim();
  if (!said || NO_OPENER.test(said)) return null;
  return letters > LONG_CONVERSATION_LETTERS ? "slow" : "quick";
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
