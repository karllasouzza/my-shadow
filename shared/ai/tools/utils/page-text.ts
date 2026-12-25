import { Parser } from "htmlparser2";

/** A piece of the page, in the order that the person reads it. */
export interface PageBlock {
  kind: "heading" | "paragraph" | "item";
  text: string;
}

export interface PageContent {
  title: string;
  /** As the page says, like "pt-BR". Many do not say. */
  language: string;
  isRecipe: boolean;
  /** The main text, without menus, ads and comments. */
  blocks: PageBlock[];
  /** The titles that a page of news links to. */
  headlines: string[];
  /** Every line and link, for a price or score that is out of the main text. */
  lines: string[];
  /** The first row of the table that each row belongs to. */
  headers: ReadonlyMap<string, string>;
  date: number | null;
}

const NOT_TEXT = new Set(
  "script style noscript svg nav footer aside button select textarea iframe template dialog figure figcaption video audio object".split(
    " ",
  ),
);
const VOID = new Set(
  "area base br col embed hr img input link meta source track wbr".split(" "),
);
const BLOCKS = new Set(
  "address article blockquote body dd details div dl dt fieldset form h1 h2 h3 h4 h5 h6 header html li main ol p pre section summary table tbody td tfoot th thead tr ul".split(
    " ",
  ),
);
/** These hold the whole page, whatever the names of their classes. */
const WHOLE_PAGE = new Set(["html", "body", "main", "article"]);
/** These wait for something to happen, so what they say may not be true. */
const NOT_SHOWN =
  /(?:^|[\s_-])(?:cookies?|lgpd|modal|popup|tooltip)(?=$|[\s_-])/i;
const EXTRA =
  /(?:^|[\s_-])(?:ads?|adsense|ambox|advert\w*|anuncios?|publicidade|author-box|author-bio|byline|caption|banner|breadcrumbs?|comments?|comentarios?|disqus|footer|gallery|infobox|legenda|login|menu|navbar|newsletter|outbrain|paywall|promo|recommend\w*|references|reflist|relacionad[ao]s?|related|rodape|share|sharing|sidebar|social|sponsored|taboola|tags|toolbar|veja-mais|leia-mais|widget)(?=$|[\s_-])/i;

/** Lines that the sites put around the text, and that say nothing alone. */
const NOISE =
  /^(?:[↑^]|autor(?:es)?|author|role|published|publicidade|foto:|imagem:|fonte:|t[oó]picos deste artigo|[ií]ndice|sum[aá]rio|galeria de fotos|adicione? .*(?:google|favorit)|siga .*(?:google|whatsapp|instagram)|compartilh\w+|copiar link|tempo de leitura|\d+ min(?:utos)? de leitura)/i;
/** Many recipes write these in bold, and not as headings. */
const RECIPE_HEADING =
  /^(?:ingredientes|modo de (?:preparo|fazer)|preparo|massa|cobertura|calda|recheio|montagem)(?: d[aeo] [\wÀ-ÿ ]+)?:?$/i;

const CELLS = " | ";
const MIN_PARAGRAPH = 25;
/** With less, the main part was probably another one. */
const MIN_TEXT = 200;
const MIN_HEADLINE = 30;
const MAX_HEADLINE = 180;

interface Node {
  tag: string;
  parent: Node | null;
  depth: number;
  /** Never text for the person. */
  skipped: boolean;
  /** Looks like an ad or a menu, by its name. */
  isExtra: boolean;
  score: number;
}

interface RawBlock extends PageBlock {
  node: Node;
  linked: number;
}

const clean = (text: string): string =>
  text
    .replace(/\[\d+\]/g, "")
    .replace(/[\s\u00a0\u200b\ufeff]+/g, " ")
    .trim();

const isInside = (node: Node | null, container: Node): boolean => {
  for (let at = node; at && at.depth >= container.depth; at = at.parent) {
    if (at === container) return true;
  }
  return false;
};

const namesOf = ({ class: names = "", id = "" }: Record<string, string>) =>
  `${names} ${id}`;

function isHidden(tag: string, attributes: Record<string, string>): boolean {
  if (NOT_TEXT.has(tag)) return true;
  if ("hidden" in attributes || attributes["aria-hidden"] === "true")
    return true;
  if (/^(?:navigation|banner|contentinfo|dialog)$/.test(attributes.role ?? ""))
    return true;
  return !WHOLE_PAGE.has(tag) && NOT_SHOWN.test(namesOf(attributes));
}

function hasExtraName(
  tag: string,
  attributes: Record<string, string>,
): boolean {
  if (WHOLE_PAGE.has(tag)) return false;
  return EXTRA.test(namesOf(attributes));
}

interface Headline {
  text: string;
  isExtra: boolean;
}

/** Reads the page once, from start to end, without building the whole tree. */
function readBlocks(html: string) {
  const blocks: RawBlock[] = [];
  const headlines: Headline[] = [];
  const lines = new Set<string>();
  const dates: string[] = [];
  const headers = new Map<string, string>();
  const firstRows = new Map<Node, string>();
  const data: string[] = [];
  let title = "";
  let language = "";
  // <html> and <body> are optional in a page.
  let node: Node = {
    tag: "page",
    parent: null,
    depth: 0,
    skipped: false,
    isExtra: false,
    score: 0,
  };
  let text = "";
  let linked = 0;
  let link: string | null = null;
  let isTitle = false;
  let isData = false;
  let isNewTag = false;
  let isArticle = false;

  const addHeadline = (written: string) => {
    if (written.length < MIN_HEADLINE || written.length > MAX_HEADLINE) return;
    headlines.push({ text: written, isExtra: node.isExtra });
  };

  const flush = () => {
    const written = clean(text);
    let owner = node;
    // The text of a <strong> belongs to the paragraph around it.
    while (owner.parent && !BLOCKS.has(owner.tag)) owner = owner.parent;
    if (/[\p{L}\p{N}]/u.test(written)) {
      lines.add(written);
      if (written.includes(CELLS)) {
        let table: Node | null = owner;
        while (table && table.tag !== "table") table = table.parent;
        const first = table && firstRows.get(table);
        if (first) headers.set(written, first);
        else if (table) firstRows.set(table, written);
      }
      let holder: Node | null = owner;
      let kind: PageBlock["kind"] = "paragraph";
      for (let up = 0; holder && up < 3; up++, holder = holder.parent) {
        if (/^h[1-6]$/.test(holder.tag)) kind = "heading";
        else if (/^(?:li|tr|dt|dd)$/.test(holder.tag)) kind = "item";
        else continue;
        break;
      }
      if (kind === "paragraph" && RECIPE_HEADING.test(written))
        kind = "heading";
      blocks.push({ kind, text: written, node: owner, linked });
      if (kind === "heading") addHeadline(written);
    }
    text = "";
    linked = 0;
  };

  const parser = new Parser(
    {
      onopentag(tag, attributes) {
        if (tag === "html") language = attributes.lang ?? "";
        if (tag === "title" && !title) isTitle = true;
        if (tag === "script") {
          isData = /ld\+json/i.test(attributes.type ?? "");
          if (isData) data.push("");
        }
        if (attributes.property === "og:type") {
          isArticle = attributes.content === "article";
        }
        const about = attributes.property ?? attributes.itemprop ?? "";
        if (
          /^(?:article:(?:published|modified)_time|date(?:Published|Modified))$/.test(
            about,
          )
        ) {
          dates.push(attributes.content ?? attributes.datetime ?? "");
        }
        if (tag === "br") text += " ";
        if (VOID.has(tag)) return;
        // Cells of a row stay in one line.
        const isCell = tag === "td" || tag === "th";
        if (isCell && text.trim()) text += CELLS;
        else if (BLOCKS.has(tag) && !isCell) flush();
        node = {
          tag,
          parent: node,
          depth: node.depth + 1,
          skipped: node.skipped || isHidden(tag, attributes),
          isExtra: node.isExtra || hasExtraName(tag, attributes),
          score: 0,
        };
        isNewTag = true;
        if (link) link += " ";
        if (tag === "a") link = "";
      },
      ontext(piece) {
        if (isTitle) title += piece;
        else if (isData) data[data.length - 1] += piece;
        else if (!node.skipped) {
          // Side by side, but not one word: "0,1" and "17%", "5%" and "Agora".
          const gap = isNewTag && /[\d%]$/.test(text) && /^[\dA-Z]/.test(piece);
          text += gap ? ` ${piece}` : piece;
          isNewTag = false;
          if (link !== null) {
            link += piece;
            linked += clean(piece).length;
          }
        }
      },
      onclosetag(tag) {
        // Cards put each part in its own element, with no space between them.
        if (link) link += " ";
        if (tag === "title") isTitle = false;
        if (tag === "script") isData = false;
        if (VOID.has(tag)) return;
        if (tag === "a" && link !== null) {
          const written = clean(link).replace(/ ([,.;:!?])/g, "$1");
          if (written) lines.add(written);
          addHeadline(written);
          link = null;
        }
        const isInRow = tag === "td" || tag === "th";
        if (BLOCKS.has(tag) && !isInRow) flush();
        if (node.parent) node = node.parent;
      },
    },
    { decodeEntities: true, lowerCaseTags: true },
  );
  parser.write(html);
  parser.end();
  flush();
  return {
    title: clean(title),
    language,
    blocks,
    headlines,
    lines: [...lines],
    headers,
    // Pages that are always updated give the date they were created.
    dates: isArticle ? dates : [],
    data,
  };
}

/**
 * The part of the page that holds the text, by the rule of the reader modes:
 * each paragraph counts for the element around it, and half for the next one.
 */
function findMain(blocks: readonly RawBlock[]): Node | null {
  let best: Node | null = null;
  for (const { kind, text, linked, node } of blocks) {
    if (kind === "heading" || text.length < MIN_PARAGRAPH) continue;
    if (linked > text.length / 2) continue;
    const points =
      1 + text.split(",").length + Math.min(Math.floor(text.length / 100), 3);
    let share = 1;
    for (
      let at = node.parent, up = 0;
      at && at.tag !== "html" && up < 4;
      at = at.parent, up++
    ) {
      at.score += points * share;
      share /= 2;
      if (!best || at.score > best.score) best = at;
    }
  }
  if (!best) return null;
  // The text can be split between brothers, one for each section.
  for (let at = best.parent; at; at = at.parent) {
    if (at.tag === "article" || at.tag === "main") return at;
  }
  const { parent } = best;
  return parent && parent.score >= best.score * 0.75 ? parent : best;
}

// ─── What the page says about itself, for search engines (schema.org) ───

type Data = Record<string, unknown>;

function* eachData(value: unknown, depth = 0): Generator<Data> {
  if (depth > 5 || !value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) yield* eachData(item, depth + 1);
    return;
  }
  const found = value as Data;
  yield found;
  yield* eachData(found["@graph"], depth + 1);
  yield* eachData(found["mainEntity"], depth + 1);
}

const isA = (data: Data, type: string): boolean =>
  [data["@type"]].flat().includes(type);

/** The data can bring tags and entities inside the text. */
function plain(value: unknown): string {
  if (typeof value !== "string") return "";
  if (!/[<&]/.test(value)) return clean(value);
  let text = "";
  const parser = new Parser({
    ontext: (piece) => (text += piece),
    onopentagname: () => (text += " "),
  });
  parser.end(value);
  return clean(text);
}

/** Steps come as one text, a list of texts, or sections with lists inside. */
function stepsOf(value: unknown): PageBlock[] {
  if (typeof value === "string") {
    return value
      .split(/\n+|<\/(?:p|li)>|<br\s*\/?>/i)
      .map((line) => ({ kind: "item" as const, text: plain(line) }))
      .filter(({ text }) => text);
  }
  if (Array.isArray(value)) return value.flatMap(stepsOf);
  if (!value || typeof value !== "object") return [];
  const step = value as Data;
  if (step.itemListElement) {
    const name = plain(step.name);
    const steps = stepsOf(step.itemListElement);
    return name && steps.length > 1
      ? [{ kind: "heading", text: name }, ...steps]
      : steps;
  }
  return stepsOf(step.text ?? step.name);
}

function recipeIn(all: readonly Data[]): PageBlock[] | null {
  const recipe = all.find((data) => isA(data, "Recipe"));
  if (!recipe) return null;
  const ingredients = [recipe.recipeIngredient ?? recipe.ingredients]
    .flat()
    .flatMap(stepsOf);
  const steps = stepsOf(recipe.recipeInstructions);
  if (ingredients.length === 0 || steps.length === 0) return null;
  return [
    { kind: "heading", text: "Ingredientes" },
    ...ingredients,
    { kind: "heading", text: "Modo de preparo" },
    ...steps,
  ];
}

function parseData(texts: readonly string[]): Data[] {
  return texts.flatMap((text) => {
    try {
      // Some pages leave line breaks inside the texts, which JSON refuses.
      return [...eachData(JSON.parse(text.replace(/[\u0000-\u001f]+/g, " ")))];
    } catch {
      return [];
    }
  });
}

/** The price of a shop is in its data even when the page draws it later. */
function pricesIn(all: readonly Data[]): string[] {
  return all.flatMap((data) => {
    const name = plain(data.name);
    if (!name || !(isA(data, "Product") || isA(data, "ProductGroup")))
      return [];
    return [data.offers].flat().flatMap((offer) => {
      const { lowPrice, highPrice, price, priceCurrency } = (offer ??
        {}) as Data;
      if (priceCurrency !== "BRL") return [];
      const values = [
        ...new Set([lowPrice ?? price, highPrice].map(Number)),
      ].filter((value) => value > 0);
      if (values.length === 0) return [];
      const shown = values.map(
        (value) =>
          `R$ ${value
            .toFixed(2)
            .replace(".", ",")
            .replace(/\B(?=(?:\d{3})+,)/g, ".")}`,
      );
      return [`${name}: ${shown.join(" a ")}`];
    });
  });
}

/** "ReportageNewsArticle" is an article too. */
const isWritten = (data: Data): boolean =>
  [data["@type"]]
    .flat()
    .some((type) => /(?:Article|BlogPosting|Recipe)$/.test(String(type)));

function latest(dates: readonly unknown[]): number | null {
  const times = dates
    .map((date) => (typeof date === "string" ? Date.parse(date) : NaN))
    // A date in the future is of an event, or a mistake.
    .filter((time) => time <= Date.now());
  return times.length > 0 ? Math.max(...times) : null;
}

const sizeOf = (blocks: readonly PageBlock[]): number =>
  blocks.reduce((size, { text }) => size + text.length, 0);

const unique = (texts: readonly string[]): string[] => [...new Set(texts)];

function textIn(blocks: readonly RawBlock[], main: Node | null): PageBlock[] {
  const seen = new Set<string>();
  return blocks
    .filter(({ kind, text, linked, node }) => {
      if (main && !isInside(node, main)) return false;
      // Sugar can be in the cake and in the icing.
      if (kind === "paragraph" && seen.has(text)) return false;
      if (linked > text.length / 2 || NOISE.test(text)) return false;
      if (kind === "paragraph" && text.length < MIN_PARAGRAPH) return false;
      seen.add(text);
      return true;
    })
    .map(({ kind, text }) => ({ kind, text }))
    .filter(
      // A heading alone was for a list that did not stay.
      ({ kind, text }, index, kept) =>
        kind !== "heading" ||
        RECIPE_HEADING.test(text) ||
        (kept[index + 1] !== undefined && kept[index + 1].kind !== "heading"),
    );
}

/** Takes the main text out of a page, as it was written. */
export function readPage(html: string): PageContent {
  const { blocks, headlines, data, dates, lines, ...rest } = readBlocks(html);
  const all = parseData(data);
  const named = headlines.filter(({ isExtra }) => !isExtra);
  const page = {
    ...rest,
    // Some sites call their own list of news "recommended".
    headlines: unique(
      (named.length >= 5 ? named : headlines).map((h) => h.text),
    ),
    lines: [...pricesIn(all), ...lines],
    date: latest([
      ...dates,
      ...all
        .filter(isWritten)
        .flatMap((item) => [item.dateModified, item.datePublished]),
    ]),
  };
  const recipe = recipeIn(all);
  if (recipe) return { ...page, blocks: recipe, isRecipe: true };

  const ownBlocks = blocks.filter(({ node }) => !node.isExtra);
  const options = [
    () => textIn(ownBlocks, findMain(ownBlocks)),
    () => textIn(ownBlocks, null),
    () => textIn(blocks, findMain(blocks)),
  ];
  let text: PageBlock[] = [];
  for (const read of options) {
    const found = read();
    if (sizeOf(found) > sizeOf(text)) text = found;
    if (sizeOf(text) >= MIN_TEXT) break;
  }
  return { ...page, blocks: text, isRecipe: false };
}
