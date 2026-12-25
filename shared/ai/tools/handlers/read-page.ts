import { keywords } from "@/shared/memory/text";
import { aiInfo } from "../../log";
import type { ToolRegistration, WebPage } from "../types";
import { toolFail, toolOk } from "../types";
import { readPage, type PageBlock } from "../utils/page-text";
import { fetchUrl } from "./fetch-url";

/** A recipe is only useful whole. */
const MAX_RECIPE_CHARS = 4_000;
const MAX_TEXT_CHARS = 1_200;
/** Less than this is a notice of the site, and not its text. */
const MIN_TEXT_CHARS = 120;
const MAX_HEADLINES = 8;
const MIN_HEADLINES = 5;

const countWords = (text: string, words: readonly string[]): number => {
  const inText = new Set(keywords(text));
  return words.filter((word) => inText.has(word)).length;
};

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
  about: string,
  blocks: readonly PageBlock[],
  max: number,
): PageBlock[] {
  const words = keywords(about);
  let start = 0;
  let best = 0;
  let heading = 0;
  blocks.forEach(({ kind }, index) => {
    if (kind === "heading") {
      if (blocks[index - 1]?.kind !== "heading") heading = index;
      return;
    }
    const isUnderHeading = blocks
      .slice(heading, index)
      .every((block) => block.kind === "heading");
    const from = isUnderHeading ? heading : index;
    const said = blocks
      .slice(from, index + 1)
      .map((block) => block.text)
      .join(" ");
    const score = countWords(said, words);
    if (score > best) {
      best = score;
      start = from;
    }
  });
  return takeWhile(blocks.slice(start), max);
}

/** Opens one result of the search and brings its own words. */
export const readPageDefinition: ToolRegistration = {
  name: "read_page",
  description: "Open a public page and return its main text.",
  inputSchema: {
    type: "object",
    properties: {
      url: { type: "string", description: "Address of the page" },
      about: { type: "string", description: "Subject to find in the page" },
    },
    required: ["url"],
  },
  handler: async (params, context) => {
    // Android refuses pages without encryption.
    const url = String(params["url"] ?? "").replace(/^http:/i, "https:");
    const about = String(params["about"] ?? "");
    const fetched = await fetchUrl(url, {
      signal: context?.signal,
      timeoutMs: 8_000,
      retryAttempts: 0,
      maxSizeBytes: 3 * 1024 * 1024,
      isArticle: true,
    });
    if (!fetched.success) {
      return toolFail(fetched.error.code, fetched.error.message);
    }
    const { html, contentType } = fetched.data;
    if (contentType && !/html/i.test(contentType)) {
      return toolFail("PARSE_ERROR", "This address is not a page.");
    }

    const startedAt = Date.now();
    const page = readPage(html);
    const isAboutNews = /not[ií]cia|manchete|novidade/i.test(about);
    const useHeadlines = isAboutNews && page.headlines.length >= MIN_HEADLINES;
    const blocks: PageBlock[] = page.isRecipe
      ? takeWhile(page.blocks, MAX_RECIPE_CHARS)
      : useHeadlines
        ? page.headlines
            .slice(0, MAX_HEADLINES)
            .map((text) => ({ kind: "item", text }))
        : closestTo(about, page.blocks, MAX_TEXT_CHARS);
    const text = blocks.map((block) => block.text).join(" ");
    aiInfo(
      "TOOL:read_page",
      `html=${html.length} text=${text.length} ms=${Date.now() - startedAt}`,
    );
    if (text.length < MIN_TEXT_CHARS) {
      return toolFail("PARSE_ERROR", "This page has no text to read.");
    }
    const isPortuguese = !page.language || /^pt/i.test(page.language);
    const words = keywords(about);
    const covered = countWords(`${page.title} ${text}`, words);
    return toolOk<WebPage>({
      blocks,
      isGoodMatch: isPortuguese && covered >= words.length / 2,
    });
  },
};
