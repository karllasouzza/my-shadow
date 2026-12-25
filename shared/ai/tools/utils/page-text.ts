import { Parser } from "htmlparser2";

/** A piece of the page, in the order that the person reads it. */
export interface PageBlock {
  kind: "heading" | "paragraph" | "item";
  text: string;
}

interface PageContent {
  title: string;
  /** As the page says, like "pt-BR". Many do not say. */
  language: string;
  isRecipe: boolean;
  /** The main text, without menus, ads and comments. */
  blocks: PageBlock[];
  /** The titles that a page of news links to. */
  headlines: string[];
}

const NOT_TEXT = new Set(
  "script style noscript svg nav footer aside button select textarea iframe template dialog figure video audio object".split(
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
const EXTRA =
  /(?:^|[\s_-])(?:ads?|adsense|advert\w*|anuncios?|publicidade|author-box|banner|breadcrumbs?|comments?|comentarios?|cookies?|disqus|footer|lgpd|login|menu|modal|navbar|newsletter|outbrain|paywall|popup|promo|recommend\w*|relacionad[ao]s?|related|rodape|share|sharing|sidebar|social|sponsored|taboola|tags|toolbar|veja-mais|leia-mais|widget)(?=$|[\s_-])/i;

const MIN_PARAGRAPH = 25;
const MIN_HEADLINE = 30;
const MAX_HEADLINE = 180;

interface Node {
  tag: string;
  parent: Node | null;
  depth: number;
  skipped: boolean;
  score: number;
}

interface RawBlock extends PageBlock {
  node: Node;
  linked: number;
}

const clean = (text: string): string =>
  text.replace(/[\s\u00a0\u200b\ufeff]+/g, " ").trim();

const isInside = (node: Node | null, container: Node): boolean => {
  for (let at = node; at && at.depth >= container.depth; at = at.parent) {
    if (at === container) return true;
  }
  return false;
};

function isExtra(tag: string, attributes: Record<string, string>): boolean {
  if (NOT_TEXT.has(tag)) return true;
  if ("hidden" in attributes || attributes["aria-hidden"] === "true")
    return true;
  if (/^(?:navigation|banner|contentinfo|dialog)$/.test(attributes.role ?? ""))
    return true;
  if (WHOLE_PAGE.has(tag)) return false;
  return EXTRA.test(`${attributes.class ?? ""} ${attributes.id ?? ""}`);
}

/** Reads the page once, from start to end, without building the whole tree. */
function readBlocks(html: string) {
  const blocks: RawBlock[] = [];
  const headlines = new Set<string>();
  const data: string[] = [];
  let title = "";
  let language = "";
  // <html> and <body> are optional in a page.
  let node: Node = {
    tag: "page",
    parent: null,
    depth: 0,
    skipped: false,
    score: 0,
  };
  let text = "";
  let linked = 0;
  let link: string | null = null;
  let isTitle = false;
  let isData = false;

  const flush = () => {
    const written = clean(text);
    let owner = node;
    // The text of a <strong> belongs to the paragraph around it.
    while (owner.parent && !BLOCKS.has(owner.tag)) owner = owner.parent;
    if (written) {
      let holder: Node | null = owner;
      let kind: PageBlock["kind"] = "paragraph";
      for (let up = 0; holder && up < 3; up++, holder = holder.parent) {
        if (/^h[1-6]$/.test(holder.tag)) kind = "heading";
        else if (/^(?:li|tr|dt|dd)$/.test(holder.tag)) kind = "item";
        else continue;
        break;
      }
      blocks.push({ kind, text: written, node: owner, linked });
      if (
        kind === "heading" &&
        written.length >= MIN_HEADLINE &&
        written.length <= MAX_HEADLINE
      ) {
        headlines.add(written);
      }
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
        if (tag === "br") text += " ";
        if (VOID.has(tag)) return;
        // Cells of a row stay in one line.
        const isCell = tag === "td" || tag === "th";
        if (isCell && text.trim()) text += " | ";
        else if (BLOCKS.has(tag) && !isCell) flush();
        node = {
          tag,
          parent: node,
          depth: node.depth + 1,
          skipped: node.skipped || isExtra(tag, attributes),
          score: 0,
        };
        if (tag === "a") link = "";
      },
      ontext(piece) {
        if (isTitle) title += piece;
        else if (isData) data[data.length - 1] += piece;
        else if (!node.skipped) {
          text += piece;
          if (link !== null) {
            link += piece;
            linked += clean(piece).length;
          }
        }
      },
      onclosetag(tag) {
        if (tag === "title") isTitle = false;
        if (tag === "script") isData = false;
        if (VOID.has(tag)) return;
        if (tag === "a" && link !== null) {
          const written = clean(link);
          if (
            written.length >= MIN_HEADLINE &&
            written.length <= MAX_HEADLINE
          ) {
            headlines.add(written);
          }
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
    headlines: [...headlines],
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

/** Takes the main text out of a page, as it was written. */
export function readPage(html: string): PageContent {
  const { blocks, data, ...page } = readBlocks(html);
  const recipe = recipeIn(parseData(data));
  if (recipe) return { ...page, blocks: recipe, isRecipe: true };

  const main = findMain(blocks);
  const seen = new Set<string>();
  const kept = blocks.filter(({ kind, text, linked, node }) => {
    if (!main || !isInside(node, main) || seen.has(text)) return false;
    if (linked > text.length / 2) return false;
    if (kind === "paragraph" && text.length < MIN_PARAGRAPH) return false;
    seen.add(text);
    return true;
  });
  return {
    ...page,
    blocks: kept.map(({ kind, text }) => ({ kind, text })),
    isRecipe: false,
  };
}
