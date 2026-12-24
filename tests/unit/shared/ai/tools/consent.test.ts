import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  spyOn,
} from "bun:test";
import {
  answerConsent,
  denyPendingConsents,
  pendingConsents$,
  requestConsent,
} from "@/shared/ai/tools/consent";
import { ToolEngine } from "@/shared/ai/tools/engine";
import { webSearchDefinition } from "@/shared/ai/tools/handlers/web-search";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("web search consent", () => {
  let engine: ToolEngine;
  let fetchSpy: ReturnType<typeof spyOn>;

  beforeEach(() => {
    engine = new ToolEngine();
    engine.register(webSearchDefinition);
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () =>
      new Response("<html></html>", {
        headers: { "content-type": "text/html" },
      })) as unknown as typeof fetch);
  });

  afterEach(() => {
    denyPendingConsents();
    fetchSpy.mockRestore();
  });

  const search = (query: string) =>
    engine.execute("web_search", { query }, { requestConsent });

  it("sends nothing until the user allows, then sends the shown query", async () => {
    const result = search("dor de cabeça");
    await tick();
    expect(fetchSpy).not.toHaveBeenCalled();
    const [request] = pendingConsents$.peek();
    expect(request.params).toEqual({ query: "dor de cabeça" });

    answerConsent(request.id, true);
    expect((await result).success).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetchSpy.mock.calls[0][0]));
    expect(url.hostname).toBe("html.duckduckgo.com");
    expect(url.searchParams.get("q")).toBe("dor de cabeça");
  });

  it("sends nothing when the user declines", async () => {
    const result = search("segredo");
    await tick();
    answerConsent(pendingConsents$.peek()[0].id, false);
    expect(await result).toMatchObject({
      success: false,
      error: { code: "USER_DECLINED" },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("declines when no consent handler is provided", async () => {
    const result = await engine.execute("web_search", { query: "segredo" });
    expect(result).toMatchObject({ error: { code: "USER_DECLINED" } });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("asks separately for each search", async () => {
    const first = search("um");
    const second = search("dois");
    await tick();
    const [a, b] = pendingConsents$.peek();
    answerConsent(a.id, true);
    // A repeated tap on the first dialog must not answer the second.
    answerConsent(a.id, true);
    expect((await first).success).toBe(true);
    expect(pendingConsents$.peek()).toHaveLength(1);
    answerConsent(b.id, false);
    expect((await second).success).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("declines pending searches when the generation is cancelled", async () => {
    const results = [search("um"), search("dois")];
    await tick();
    denyPendingConsents();
    for (const result of await Promise.all(results)) {
      expect(result.success).toBe(false);
    }
    expect(pendingConsents$.peek()).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
