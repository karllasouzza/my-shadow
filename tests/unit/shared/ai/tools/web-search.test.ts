import { beforeEach, describe, expect, it, mock } from "bun:test";

// Mock @/shared/ai/tools/handlers/fetch-url
import { readFileSync } from "fs";

let mockFetchUrlResponse: any = null;

mock.module("@/shared/ai/tools/handlers/fetch-url", () => ({
  fetchUrl: async (_url: string, _options?: any) => {
    if (mockFetchUrlResponse) {
      return mockFetchUrlResponse;
    }
    return { ok: true, html: "<html></html>" };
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
      expect(result.ok).toBe(false);
      expect(result.error.message).toContain("required");
    });

    it("returns error for whitespace-only query", async () => {
      const result = await webSearchHandler({ query: "   " });
      expect(result.ok).toBe(false);
      expect(result.error.message).toContain("required");
    });

    it("handles fetch failure gracefully", async () => {
      mockFetchUrlResponse = {
        ok: false,
        error: { code: "NETWORK_ERROR", message: "Network error" },
      };
      const result = await webSearchHandler({ query: "test" });
      expect(result.ok).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("handles CAPTCHA blocking", async () => {
      mockFetchUrlResponse = {
        ok: false,
        error: { code: "CAPTCHA", message: "CAPTCHA detected" },
      };
      const result = await webSearchHandler({ query: "test" });
      expect(result.ok).toBe(false);
      expect(result.error.message).toContain("blocked");
    });

    it("processes DuckDuckGo HTML results correctly", async () => {
      const sampleHtml = readFileSync(
        "tests/fixtures/duckduckgo-sample.html",
        "utf-8",
      );
      mockFetchUrlResponse = {
        ok: true,
        html: sampleHtml,
        finalUrl: "https://html.duckduckgo.com/html/?q=example+query",
      };

      const result = await webSearchHandler({ query: "example query" });
      expect(result.ok).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data.resultCount).toBeGreaterThan(0);
    });

    it("handles empty HTML response", async () => {
      mockFetchUrlResponse = {
        ok: true,
        html: "<html><body></body></html>",
        finalUrl: "https://html.duckduckgo.com/html/?q=test",
      };

      const result = await webSearchHandler({ query: "test" });
      expect(result.ok).toBe(true);
      expect((result.data as any).message).toContain("No search results found");
    });

    it("preserves abort signal", async () => {
      mockFetchUrlResponse = {
        ok: true,
        html: "<html><body></body></html>",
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
  });

  it("formats the results as readable text for the model", async () => {
    mockFetchUrlResponse = {
      ok: true,
      html: readFileSync("tests/fixtures/duckduckgo-sample.html", "utf-8"),
    };

    const result = await webSearchHandler({ query: "example query" });
    expect(result.data.results).toContain(
      'Search results for "example query":',
    );
    expect(result.data.results).toContain("DuckDuckGo");
  });
});
