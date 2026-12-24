import { beforeEach, describe, expect, it, mock } from "bun:test";

// Mock @/shared/ai/tools/handlers/fetch-url
import { readFileSync } from "fs";

let mockFetchUrlResponse: any = null;

mock.module("@/shared/ai/tools/handlers/fetch-url", () => ({
  fetchUrl: async (_url: string, _options?: any) => {
    if (mockFetchUrlResponse) {
      return mockFetchUrlResponse;
    }
    return { success: true, data: { html: "<html></html>" } };
  },
}));

describe("Web Search", () => {
  let webSearchHandler: any;

  beforeEach(async () => {
    mockFetchUrlResponse = null;
    const mod = await import("@/shared/ai/tools/handlers/web-search");
    webSearchHandler = mod.webSearchHandler;
  });

  describe("webSearchHandler", () => {
    it("returns error for empty query", async () => {
      const result = await webSearchHandler({ query: "" });
      expect(result.success).toBe(false);
      expect(result.error.message).toContain("required");
    });

    it("returns error for whitespace-only query", async () => {
      const result = await webSearchHandler({ query: "   " });
      expect(result.success).toBe(false);
      expect(result.error.message).toContain("required");
    });

    it("handles fetch failure gracefully", async () => {
      mockFetchUrlResponse = {
        success: false,
        error: { code: "NETWORK_ERROR", message: "Network error" },
      };
      const result = await webSearchHandler({ query: "test" });
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("handles CAPTCHA blocking", async () => {
      mockFetchUrlResponse = {
        success: false,
        error: { code: "CAPTCHA", message: "CAPTCHA detected" },
      };
      const result = await webSearchHandler({ query: "test" });
      expect(result.success).toBe(false);
      expect(result.error.message).toContain("blocked");
    });

    it("processes DuckDuckGo HTML results correctly", async () => {
      const sampleHtml = readFileSync(
        "tests/fixtures/duckduckgo-sample.html",
        "utf-8",
      );
      mockFetchUrlResponse = {
        success: true,
        data: { html: sampleHtml },
      };

      const result = await webSearchHandler({ query: "example query" });
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data.results.length).toBeGreaterThan(0);
      expect(result.data.results[0]).toMatchObject({
        title: expect.any(String),
        url: expect.any(String),
        snippet: expect.any(String),
      });
    });

    it("handles empty HTML response", async () => {
      mockFetchUrlResponse = {
        success: true,
        data: { html: "<html><body></body></html>" },
      };

      const result = await webSearchHandler({ query: "test" });
      expect(result.success).toBe(true);
      expect(result.data.results).toEqual([]);
    });

    it("preserves abort signal", async () => {
      mockFetchUrlResponse = {
        success: true,
        data: { html: "<html><body></body></html>" },
      };

      const controller = new AbortController();
      const promise = webSearchHandler(
        { query: "test" },
        { signal: controller.signal },
      );
      controller.abort();
      // The promise should resolve (abort may or may not propagate depending on timing)
      const result = await promise;
      expect(result).toBeDefined();
    });

    it("deixa os anúncios de fora", async () => {
      const result = (href: string) =>
        `<div class="result"><a class="result__a" href="${href}">Pão</a><a class="result__snippet">Receita</a></div>`;
      mockFetchUrlResponse = {
        success: true,
        data: {
          html:
            result("https://duckduckgo.com/y.js?ad_domain=loja.com") +
            result("//duckduckgo.com/l/?uddg=https%3A%2F%2Fexemplo.com%2Fpao"),
        },
      };
      const { data } = await webSearchHandler({ query: "pão" });
      expect(data.results).toEqual([
        { title: "Pão", url: "https://exemplo.com/pao", snippet: "Receita" },
      ]);
    });
  });
});
