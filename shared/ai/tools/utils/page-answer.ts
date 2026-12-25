import { keywords, normalize } from "@/shared/memory/text";
import type { WebPage } from "../types";
import { readPage, type PageBlock, type PageContent } from "./page-text";

/** Recipes and instructions are only useful whole. */
const MAX_WHOLE_CHARS = 4_000;
const MAX_TEXT_CHARS = 2_000;
/** The number is the answer, and the rest only explains it. */
const MAX_AFTER_LINES = 600;
/** Less than this is a notice of the site, and not its text. */
const MIN_TEXT_CHARS = 120;
const MAX_HEADLINES = 8;
const MIN_HEADLINES = 5;
const MAX_ANSWER_LINES = 4;
const MAX_LINE_CHARS = 240;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1_000;

const ASKS_NEWS = /\b(?:noticias?|manchetes?|novidades)\b/;
const ASKS_RECIPE = /\breceitas?\b|\bcomo (?:faz|fazer|preparar)\b/;
const ASKS_HOW = /^como [a-z]+(?:ar|er|ir)\b/;
const FIRST_STEP = /\bpasso a passo\b|^passo (?:1|um)\b/;
const ASKS_RAIN = /\b(?:chover|chuva|previsao do tempo)\b/;
const ASKS_MONEY = /\b(?:quanto custa|precos?|cotacao|dolar|euro|bitcoin)\b/;
const ASKS_SCORE = /\b(?:placar|jogos?|ganhou|venceu|resultado)\b/;
const ASKS_FRESH =
  /\b(?:hoje|ontem|amanha|agora|ultim[oa]s?|noticias?|cotacao|dolar|euro|bitcoin|chover|placar)\b/;

const MONEY = /R\$\s?\d|\d,\d{2}\b/;
const RAIN = /\d\s?(?:%|mm\b)/;
const SCORE = /\b\d{1,2}(?:\s*(?:x|×|a|-|–)\s*|\s+)\d{1,2}\b/i;

const INGREDIENTS = /^ingredientes\b/;
const PREPARATION =
  /^(?:modo de (?:preparo|fazer|preparar)|preparo|como fazer)\b/;
const AFTER_RECIPE =
  /^(?:leia|veja|confira|galeria|mais receitas|outras receitas|comentarios|receitas relacionadas|compartilhe|adicione)\b/;

const sizeOf = (blocks: readonly PageBlock[]): number =>
  blocks.reduce((size, { text }) => size + text.length, 0);

/** Shops write the same console in two ways. */
const wordsOf = (text: string): string[] =>
  keywords(text.replace(/\bplaystation\s?(\d)/gi, "ps$1"));

function countWords(text: string, words: readonly string[]): number {
  const inText = new Set(wordsOf(text));
  return words.filter((word) => inText.has(word)).length;
}

/** Whole blocks, in order. Only a first one that is too long is cut. */
function takeWhile(blocks: readonly PageBlock[], max: number): PageBlock[] {
  const taken: PageBlock[] = [];
  let size = 0;
  for (const block of blocks) {
    if (size + block.text.length > max) {
      if (taken.every(({ kind }) => kind === "heading")) {
        const end = block.text.lastIndexOf(" ", max - size);
        taken.push({ ...block, text: `${block.text.slice(0, end)}…` });
      }
      break;
    }
    taken.push(block);
    size += block.text.length;
  }
  while (taken.at(-1)?.kind === "heading") taken.pop();
  return taken;
}

/** Starts where the page talks about the subject: the first, when it ties. */
function closestTo(
  words: readonly string[],
  blocks: readonly PageBlock[],
): PageBlock[] {
  let start = 0;
  let best = 0;
  blocks.forEach(({ kind, text }, index) => {
    if (kind === "heading") return;
    const before = blocks[index - 1];
    const heading = before?.kind === "heading" ? before.text : "";
    const score = countWords(`${heading} ${text}`, words);
    if (score > best) {
      best = score;
      start = heading ? index - 1 : index;
    }
  });
  return blocks.slice(start);
}

/** From the ingredients to the end of the preparation, when the page has both. */
function writtenRecipe(blocks: readonly PageBlock[]): PageBlock[] | null {
  const lines = blocks.map(({ text }) => normalize(text));
  const start = lines.findIndex((line) => INGREDIENTS.test(line));
  const preparation = lines.findIndex(
    (line, index) => index > start && PREPARATION.test(line),
  );
  if (start < 0 || preparation < 0) return null;
  const end = lines.findIndex(
    (line, index) =>
      index > preparation &&
      (blocks[index].kind === "heading"
        ? AFTER_RECIPE.test(line)
        : /^(?:leia|veja) (?:tambem|mais)\b/.test(line)),
  );
  return blocks.slice(start, end < 0 ? undefined : end);
}

/** The steps, and not the introduction and the list of materials. */
function instructions(
  blocks: readonly PageBlock[],
  words: readonly string[],
): readonly PageBlock[] {
  const start = blocks.findIndex(
    ({ kind, text }) => kind === "heading" && FIRST_STEP.test(normalize(text)),
  );
  return start < 0 ? closestTo(words, blocks) : blocks.slice(start);
}

/** The short lines with the number that was asked, even inside a link. */
function answerLines(
  { lines, headers }: Pick<PageContent, "lines" | "headers">,
  words: readonly string[],
  number: RegExp,
  isTomorrow: boolean,
): PageBlock[] {
  const found = lines
    .filter((text) => text.length <= MAX_LINE_CHARS && number.test(text))
    .map((text) => {
      const score = countWords(text, words);
      const isDay = isTomorrow && /\bamanha\b/.test(normalize(text));
      return { text, score: score && isDay ? score + 1 : score };
    });
  const best = Math.max(0, ...found.map(({ score }) => score));
  if (best === 0) return [];
  return found
    .filter(({ score }) => score === best)
    .slice(0, MAX_ANSWER_LINES)
    .flatMap(({ text }) => [headers.get(text) ?? "", text])
    .filter((text, index, all) => text && all.indexOf(text) === index)
    .map((text) => ({ kind: "item", text }));
}

/** What the page says about the request, copied, or null when it says nothing. */
export function answerFromPage(
  html: string,
  about: string,
  now = Date.now(),
): WebPage | null {
  const page = readPage(html);
  const asked = normalize(about);
  // The site of a newspaper does not say "news" in each of its titles.
  const words = wordsOf(
    ASKS_NEWS.test(asked)
      ? asked.replace(/\b(?:noticias?|manchetes?|novidades|ultimas)\b/g, "")
      : about,
  );
  const number = ASKS_RAIN.test(asked)
    ? RAIN
    : ASKS_MONEY.test(asked)
      ? MONEY
      : ASKS_SCORE.test(asked)
        ? SCORE
        : null;

  let blocks: PageBlock[];
  const recipe = page.isRecipe
    ? page.blocks
    : ASKS_RECIPE.test(asked)
      ? writtenRecipe(page.blocks)
      : null;
  const lines = number
    ? answerLines(
        page,
        // "Vai chover" is answered with "chuva".
        number === RAIN ? [...words, ...keywords("chuva")] : words,
        number,
        /\bamanha\b/.test(asked),
      )
    : [];
  if (recipe) {
    blocks = takeWhile(recipe, MAX_WHOLE_CHARS);
  } else if (ASKS_NEWS.test(asked) && page.headlines.length >= MIN_HEADLINES) {
    blocks = page.headlines
      .filter((text) => !page.title.startsWith(text))
      .slice(0, MAX_HEADLINES)
      .map((text) => ({ kind: "item", text }));
  } else {
    const used = new Set(lines.map(({ text }) => text));
    const isHow = ASKS_HOW.test(asked);
    const rest = isHow
      ? instructions(page.blocks, words)
      : closestTo(words, page.blocks).filter(({ text }) => !used.has(text));
    const max = isHow
      ? MAX_WHOLE_CHARS
      : lines.length > 0
        ? MAX_AFTER_LINES
        : MAX_TEXT_CHARS;
    blocks = [...lines, ...takeWhile(rest, max)];
  }
  if (!recipe && lines.length === 0 && sizeOf(blocks) < MIN_TEXT_CHARS)
    return null;

  const text = blocks.map((block) => block.text).join(" ");
  const hasNumber = blocks.some(
    (block) => number?.test(block.text) && countWords(block.text, words) > 0,
  );
  const isPortuguese = !page.language || /^pt/i.test(page.language);
  const isOld =
    ASKS_FRESH.test(asked) &&
    page.date !== null &&
    now - page.date > MAX_AGE_MS;
  return {
    blocks,
    date: page.date,
    isGoodMatch:
      isPortuguese &&
      !isOld &&
      (!number || lines.length > 0 || hasNumber) &&
      countWords(`${page.title} ${text}`, words) >= words.length / 2,
  };
}
