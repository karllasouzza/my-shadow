import { aiInfo } from "../../log";
import type { ToolRegistration } from "../types";
import { toolFail, toolOk } from "../types";
import { answerFromPage } from "../utils/page-answer";
import { fetchUrl } from "./fetch-url";

/** Wikipedia refuses programs that say they are a browser. */
const headersFor = (url: string): Record<string, string> | undefined =>
  /^https:\/\/[\w.-]+\.wikipedia\.org\//i.test(url)
    ? { "User-Agent": "MyShadowApp/1.0" }
    : undefined;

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
    const fetched = await fetchUrl(url, {
      signal: context?.signal,
      timeoutMs: 8_000,
      retryAttempts: 0,
      maxSizeBytes: 3 * 1024 * 1024,
      headers: headersFor(url),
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
    const page = answerFromPage(html, String(params["about"] ?? ""));
    aiInfo(
      "TOOL:read_page",
      `html=${html.length} found=${page !== null} ms=${Date.now() - startedAt}`,
    );
    return page
      ? toolOk(page)
      : toolFail("PARSE_ERROR", "This page has no text to read.");
  },
};
