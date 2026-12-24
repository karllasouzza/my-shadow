/** Nobody ends a sentence with one of these, even when the text has a period. */
const OPEN_WORDS = new Set(
  (
    "a o as os um uma uns umas de do da dos das em no na nos nas num numa por pelo pela " +
    "pelos pelas para pra pro com sem sob sobre entre até desde ao aos à às " +
    "contra dum duma pros pras após durante mediante perante conforme cada cujo cuja cujos cujas " +
    "neste nesta nestes nestas nesse nessa nesses nessas naquele naquela naqueles naquelas " +
    "deste desta destes destas desse dessa desses dessas daquele daquela daqueles daquelas " +
    "e ou mas nem que porque pois se como quando enquanto porém portanto"
  ).split(" "),
);

/** False for a word that asks for the next one, as "de" and "porque". */
export const canEndWith = (word: string): boolean =>
  !OPEN_WORDS.has(word.toLowerCase().replace(/[^\p{L}\p{N}-]/gu, ""));

/** Whether what was heard so far sounds like a whole sentence. */
export function soundsFinished(text: string): boolean {
  const ending = text.trim().match(/([\p{L}\p{N}-]+)[^\p{L}\p{N}]*$/u);
  if (!ending) return false;
  // The listening model writes "..." when a sentence stops halfway
  const punctuation = ending[0].slice(ending[1].length);
  if (!/^[.!?]+["”»)]*$/.test(punctuation) || /\.\./.test(punctuation)) {
    return false;
  }
  return canEndWith(ending[1]);
}
