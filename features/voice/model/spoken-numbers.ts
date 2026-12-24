const UNITS =
  "zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove".split(
    " ",
  );
const TENS =
  "- - vinte trinta quarenta cinquenta sessenta setenta oitenta noventa".split(
    " ",
  );
const HUNDREDS =
  "- cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos".split(
    " ",
  );
const MONTHS =
  "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(
    " ",
  );
const ORDINALS =
  "- primeiro segundo terceiro quarto quinto sexto sétimo oitavo nono décimo".split(
    " ",
  );
const MAX = 9_999;

/** The voice says these as one strange word, or not at all. */
const SHORT_FORMS: [RegExp, string][] = [
  [/\bDra\.(?=\s|$)/g, "doutora"],
  [/\bDr\.(?=\s|$)/g, "doutor"],
  [/\bSra\.(?=\s|$)/g, "senhora"],
  [/\bSr\.(?=\s|$)/g, "senhor"],
  [/\bIA\b/g, "inteligência artificial"],
];
const MEASURES: Record<string, [string, string]> = {
  km: ["quilômetro", "quilômetros"],
  m: ["metro", "metros"],
  cm: ["centímetro", "centímetros"],
  kg: ["quilo", "quilos"],
  g: ["grama", "gramas"],
  ml: ["mililitro", "mililitros"],
  l: ["litro", "litros"],
  min: ["minuto", "minutos"],
};
/** Masculine words that end like the feminine ones. */
const MASCULINE =
  /^(dias?|(?:\p{L}*[eo])mas?|\p{L}*gramas?|mapas?|planetas?)$/iu;

/** Common feminine words that do not end in "a". */
const FEMININE =
  /^(vez(es)?|mulher(es)?|noites?|tardes?|partes?|frases?|mães?|irmãs?|(?!coração|corações)\p{L}+(ção|ções)|\p{L}+dades?|\p{L}+gens?)$/iu;

function below100(n: number): string {
  if (n < 20) return UNITS[n];
  const rest = n % 10;
  return TENS[Math.floor(n / 10)] + (rest ? ` e ${UNITS[rest]}` : "");
}

function below1000(n: number): string {
  if (n < 100) return below100(n);
  if (n === 100) return "cem";
  const rest = n % 100;
  return HUNDREDS[Math.floor(n / 100)] + (rest ? ` e ${below100(rest)}` : "");
}

/** Whole numbers from 0 to 9999. */
function inWords(n: number, isFeminine = false): string {
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  let words = below1000(rest);
  if (thousands) {
    const start = thousands === 1 ? "mil" : `${UNITS[thousands]} mil`;
    const joint = rest <= 100 || rest % 100 === 0 ? " e " : " ";
    words = rest ? start + joint + words : start;
  }
  if (!isFeminine) return words;
  return words
    .replace(/\bum$/, "uma")
    .replace(/\bdois\b/g, "duas")
    .replace(/entos\b/g, "entas");
}

/** Reads "1.500" and "12,5". Null when it is not covered. */
function amountInWords(text: string, isFeminine = false): string | null {
  const [whole, decimals] = /^\d{1,3}(\.\d{3})+(,|$)/.test(text)
    ? text.replace(/\./g, "").split(",")
    : text.split(/[.,]/);
  const value = Number(whole);
  if (value > MAX) return null;
  if (!decimals) return inWords(value, isFeminine);
  const digits =
    decimals.length <= 2 && !decimals.startsWith("0")
      ? inWords(Number(decimals))
      : [...decimals].map((digit) => UNITS[Number(digit)]).join(" ");
  return `${inWords(value)} vírgula ${digits}`;
}

function money(match: string, amount: string, scale?: string): string {
  if (scale) {
    const words = amountInWords(amount);
    return words
      ? `${words} ${scale} ${scale === "mil" ? "" : "de "}reais`
      : match;
  }
  const [whole, cents = ""] = amount.replace(/\./g, "").split(",");
  const reais = Number(whole);
  if (reais > MAX) return match;
  const centavos = Number(cents.padEnd(2, "0"));
  const parts = [];
  if (reais || !centavos) {
    parts.push(`${inWords(reais)} ${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos) {
    parts.push(
      `${inWords(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`,
    );
  }
  return parts.join(" e ");
}

function time(match: string, hour: string, minutes = ""): string {
  const hours = Number(hour);
  if (hours > 24 || Number(minutes) > 59) return match;
  const words = inWords(hours, true);
  return Number(minutes)
    ? `${words} e ${inWords(Number(minutes))}`
    : `${words} ${hours === 1 ? "hora" : "horas"}`;
}

function date(match: string, day: string, month: string, year?: string) {
  if (!Number(day) || Number(day) > 31 || !MONTHS[Number(month) - 1]) {
    return match;
  }
  const words = Number(day) === 1 ? "primeiro" : inWords(Number(day));
  const fullYear = Number(year) + (year?.length === 2 ? 2000 : 0);
  const ending = year ? ` de ${inWords(fullYear)}` : "";
  return `${words} de ${MONTHS[Number(month) - 1]}${ending}`;
}

function ordinal(match: string, digits: string, gender: string): string {
  const word = ORDINALS[Number(digits)];
  if (!word || word === "-") return match;
  return gender === "ª" ? word.replace(/o$/, "a") : word;
}

const AMOUNT = String.raw`\d+(?:\.\d{3})*(?:[.,]\d+)?`;

/** Writes in full what the voice reads wrong: numbers, times, money, dates. */
export function spellOut(text: string): string {
  for (const [short, full] of SHORT_FORMS) text = text.replace(short, full);
  return (
    text
      .replace(
        /R\$\s*(\d+(?:\.\d{3})*(?:,\d{1,2})?)(?!\d)(?:\s+(mil|milhão|milhões|bilhão|bilhões)\b)?/g,
        money,
      )
      .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g, date)
      .replace(/\b(\d{1,2})\/(\d{2})\b/g, (match, day, month) =>
        date(match, day, month),
      )
      // Without "dia", 1/2 is half of something
      .replace(/(?<=\bdia )(\d{1,2})\/(\d)\b/gi, (match, day, month) =>
        date(match, day, month),
      )
      .replace(/\b(\d{1,2})(?:h(\d{2})?|:(\d{2})h?)\b/g, (match, hour, a, b) =>
        time(match, hour, a ?? b),
      )
      .replace(/\b(\d{1,2})([ºª°])/g, ordinal)
      .replace(
        new RegExp(`\\b(${AMOUNT})\\s?%`, "g"),
        (_, amount) => `${amountInWords(amount) ?? amount} por cento`,
      )
      .replace(
        new RegExp(
          `\\b(${AMOUNT})\\s?(km|cm|kg|ml|min|m|g|l)(?![\\p{L}\\d])`,
          "giu",
        ),
        (match, amount, unit) => {
          const words = amountInWords(amount);
          const [one, many] = MEASURES[unit.toLowerCase()];
          return words ? `${words} ${amount === "1" ? one : many}` : match;
        },
      )
      .replace(
        new RegExp(
          `(?<![\\p{L}\\d])(${AMOUNT})(?![\\p{L}\\d])(?=(\\s+\\p{L}+)?)`,
          "gu",
        ),
        (match, amount, next = "") => {
          const word = next.trim();
          const isFeminine =
            FEMININE.test(word) ||
            (/as?$/i.test(word) && !MASCULINE.test(word) && word.length > 2);
          return amountInWords(amount, isFeminine) ?? match;
        },
      )
  );
}
