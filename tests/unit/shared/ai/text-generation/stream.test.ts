import { describe, expect, it, mock } from "bun:test";
import type { LlamaContext, TokenData } from "llama.rn";
mock.module("@/shared/random-id", () => ({
  generateUUID: () => "00000000-0000",
}));

mock.module("@/shared/ai/log", () => ({ aiDebug() {}, aiInfo() {} }));
const { createStreamConfig, runStream } =
  await import("@/shared/ai/text-generation/stream");

const messages = [{ role: "user" as const, content: "Oi" }];

function fakeContext(
  tokens: TokenData[],
  result: Record<string, unknown>,
  beforeToken: () => void = () => {},
) {
  let stops = 0;
  const context = {
    stopCompletion: async () => void stops++,
    completion: async (_: unknown, onToken: (data: TokenData) => void) => {
      for (const token of tokens) {
        beforeToken();
        onToken(token);
      }
      return result;
    },
  } as unknown as LlamaContext;
  return { context, stops: () => stops };
}

describe("stream", () => {
  it("informa tokens reaproveitados e avaliados", async () => {
    const { context } = fakeContext([{ token: "Olá" }], {
      tokens_evaluated: 1100,
      timings: {
        cache_n: 1180, // the engine reports the whole cache after the answer
        prompt_n: 60,
        prompt_ms: 1000,
        predicted_n: 80,
        predicted_ms: 4000,
      },
    });
    const result = await runStream(context, messages, {}, {});

    expect(result.success && result.data.timings).toMatchObject({
      cachedTokens: 1040,
      promptTokens: 60,
      generatedTokens: 80,
      tokensPerSecond: 20,
      totalMs: 5000,
    });
  });

  it("usa só a lista final de ferramentas", async () => {
    const call = (args: string) => [
      {
        type: "function" as const,
        function: { name: "web_search", arguments: args },
      },
    ];
    const { context } = fakeContext(
      [
        { token: "a", tool_calls: call('{"q') },
        { token: "b", tool_calls: call('{"query":"x"') },
      ],
      { tool_calls: call('{"query":"x"}') },
    );
    const result = await runStream(context, messages, {}, {});

    expect(
      result.success && result.data.toolCalls.map((c) => c.function),
    ).toEqual([{ name: "web_search", arguments: '{"query":"x"}' }]);
  });

  it("envia as chamadas de ferramenta com o tipo que o motor exige", () => {
    const call = { id: "1", function: { name: "f", arguments: "{}" } };
    const params = createStreamConfig(
      [{ role: "assistant", content: "", tool_calls: [call] }],
      {},
      {},
    );
    expect(params.messages).toEqual([
      {
        role: "assistant",
        content: "",
        tool_calls: [{ type: "function", ...call }],
      },
    ]);
  });

  it("para o motor quando o pedido é cancelado", async () => {
    const abort = new AbortController();
    const events: unknown[] = [];
    const { context, stops } = fakeContext([{ token: "Olá" }], {}, () =>
      abort.abort(),
    );
    const result = await runStream(
      context,
      messages,
      { abortSignal: abort.signal, onEvent: (event) => events.push(event) },
      {},
    );

    expect(!result.success && result.error.code).toBe("ABORTED");
    expect(stops()).toBeGreaterThan(0);
    expect(events).toEqual([]);
  });

  const TOOLS = [{ type: "function", function: { name: "search_files" } }];

  it("não mostra o texto cru da chamada de ferramenta", async () => {
    const shown: string[] = [];
    const { context } = fakeContext(
      ["Vou ver. ", "<tool_", "call>", '{"name": "x"}', "</tool_call>"].map(
        (token) => ({ token }),
      ),
      {},
    );
    const onEvent = (event: { type: string; token?: string }) => {
      if (event.type === "text") shown.push(event.token ?? "");
    };
    const result = await runStream(context, messages, { onEvent }, {}, TOOLS);

    expect(shown.join("")).toBe("Vou ver. ");
    expect(result.success && result.data.text).toBe("Vou ver. ");
  });

  it("mantém uma resposta que termina como o começo de uma chamada", async () => {
    const { context } = fakeContext([{ token: "2 " }, { token: "<" }], {});
    const result = await runStream(context, messages, {}, {}, TOOLS);
    expect(result.success && result.data.text).toBe("2 <");
  });

  it("dá um id à chamada que veio sem um", async () => {
    const { context } = fakeContext([], {
      tool_calls: [{ id: "", function: { name: "f", arguments: "{}" } }],
    });
    const result = await runStream(context, messages, {}, {}, TOOLS);
    expect(result.success && result.data.toolCalls[0].id).toStartWith("tc_");
  });
});
