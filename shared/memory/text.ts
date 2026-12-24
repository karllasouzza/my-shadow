/** Lower case, without accents or punctuation, with single spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Words that say nothing about the subject, already normalized. */
const STOPWORDS = new Set(
  `a o as os um uma uns umas e ou mas se que de do da dos das em no na nos nas
  por pelo pela pelos pelas para pra pro pras pros com sem sobre entre ate ao
  aos eu tu ele ela eles elas voce voces nos me mim te ti lhe si comigo
  contigo meu minha meus minhas teu tua teus tuas seu sua seus suas nosso nossa
  dele dela deles delas este esta estes estas esse essa esses essas isto isso
  aquele aquela aquilo qual quais quem quando onde como quanto quanta quantos
  quantas porque pois entao tambem ja ainda so muito muita muitos muitas
  mais menos bem mal nao sim nunca sempre hoje ontem antes
  depois enquanto amanha agora aqui ali la
  ser sou era foi sao somos eram fui estar estou esta estao estava estive tava
  to ta ter tenho tem temos tinha tive teve ha haver havia ir vou vai vamos ia
  fazer faco faz fez fiz fazendo poder posso pode pude dar dou da deu dei
  querer quero quer queria dizer disse digo falar falei contar contei lembrar
  lembra saber sei sabe achar acho acha coisa coisas algo alguma algum alguns
  algumas nada tudo todo toda todos todas outro outra outros outras mesmo mesma
  cada vez vezes dia dias gente ne oi ola obrigado obrigada favor ideia ideias
  ajuda ajudar ajude devo deveria preciso precisa seria`
    .split(/\s+/),
);

/** Ending rules, tried in order; the rest must keep at least 3 letters. */
const ENDINGS: [RegExp, string][] = [
  [/(oes|aes|aos)$/, "ao"],
  [/ais$/, "al"],
  [/eis$/, "el"],
  [/ns$/, "m"],
  [/([rz])es$/, "$1"],
  [/s$/, ""],
];
const VERB_ENDING =
  /(acao|icao|adora|ador|edora|edor|ando|endo|indo|aram|eram|iram|avam|ava|aria|eria|iria|ado|ada|ido|ida|amos|emos|imos|ei|ou|ar|er|ir)$/;

/** Joins plurals, genders and the most common verb and noun endings of a normalized word. */
export function stem(word: string): string {
  if (word.length <= 3 || /\d/.test(word)) return word;
  let base = word;
  for (const [ending, replacement] of ENDINGS) {
    if (ending.test(base)) {
      base = base.replace(ending, replacement);
      break;
    }
  }
  const withoutVerb = base.replace(VERB_ENDING, "");
  if (withoutVerb !== base && withoutVerb.length >= 4) return withoutVerb;
  const withoutVowel = base.replace(/[aeo]$/, "");
  return withoutVowel.length >= 3 ? withoutVowel : base;
}

/** The words that say what a text is about, ready to compare. */
export function keywords(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((word) => word.length > 1 && !STOPWORDS.has(word))
    .map(stem);
}

/** Short irreversible mark of a text, to recognize it without keeping it. */
export function fingerprint(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const char of normalize(text)) {
    const code = char.charCodeAt(0);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
