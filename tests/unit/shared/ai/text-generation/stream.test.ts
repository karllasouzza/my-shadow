import { describe, expect, it, mock } from "bun:test";
import type { LlamaContext } from "llama.rn";
import type { Message, StreamEvent } from "@/shared/ai/text-generation/types";

mock.module("@/shared/random-id", () => ({
  generateUUID: () => crypto.randomUUID(),
}));

const { createStreamConfig, runStream } =
  await import("@/shared/ai/text-generation/stream");

const TOOLS = [{ type: "function", function: { name: "search_files" } }];

const call = (id: string, args: string) => ({
  type: "function",
  id,
  function: { name: "search_files", arguments: args },
});

/** Replays tokens the way llama.rn does: each one carries the parse so far. */
function contextThatSends(
  tokens: { token: string; tool_calls?: unknown[] }[],
  result: Record<string, unknown>,
): LlamaContext {
  return {
    parallel: {
      completion: async (
        _params: unknown,
        onToken: (slot: number, data: unknown) => void,
      ) => {
        for (const token of tokens) onToken(1, token);
        return { promise: Promise.resolve(result), stop: () => {} };
      },
    },
  } as unknown as LlamaContext;
}

async function run(context: LlamaContext, tools?: unknown[]) {
  const events: StreamEvent[] = [];
  const result = await runStream(
    context,
    [{ role: "user", content: "oi" }],
    { onEvent: (event) => events.push(event) },
    {},
    tools,
  );
  if (!result.ok) throw new Error(result.error.message);
  return { output: result.data, events };
}

describe("runStream with tools", () => {
  const context = contextThatSends(
    [
      { token: "Vou ver. " },
      { token: "<tool_" },
      { token: "call>" },
      { token: '{"name": "search_files", ', tool_calls: [call("a", "")] },
      { token: '"arguments": {"query": ', tool_calls: [call("b", '{"query":')] },
      { token: '"aluguel"}}', tool_calls: [call("c", '{"query":"aluguel"}')] },
      { token: "</tool_call>", tool_calls: [call("d", '{"query":"aluguel"}')] },
    ],
    { tool_calls: [call("e", '{"query":"aluguel"}')] },
  );

  it("reports one call, with its complete arguments", async () => {
    const { output, events } = await run(context, TOOLS);

    expect(output.toolCalls).toEqual([
      {
        id: "e",
        function: { name: "search_files", arguments: '{"query":"aluguel"}' },
      },
    ]);
    expect(events.filter((event) => event.type === "tool_call")).toHaveLength(1);
  });

  it("does not show the raw text of the call", async () => {
    const { output, events } = await run(context, TOOLS);

    const shown = events
      .map((event) => (event.type === "text" ? event.token : ""))
      .join("");
    expect(shown).toBe("Vou ver. ");
    expect(output.text).toBe("Vou ver. ");
  });

  it("keeps an answer that ends like the start of a call", async () => {
    const { output } = await run(
      contextThatSends([{ token: "2 " }, { token: "<" }], {}),
      TOOLS,
    );
    expect(output.text).toBe("2 <");
    expect(output.toolCalls).toEqual([]);
  });

  it("gives an id to a call that has none", async () => {
    const { output } = await run(
      contextThatSends([], { tool_calls: [call("", "{}")] }),
      TOOLS,
    );
    expect(output.toolCalls[0].id).toStartWith("tc_");
  });
});

describe("createStreamConfig", () => {
  it("sends the type that the chat template requires in each call", () => {
    const messages: Message[] = [
      {
        role: "assistant",
        content: "",
        tool_calls: [
          { id: "1", function: { name: "search_files", arguments: "{}" } },
        ],
      },
    ];
    expect(createStreamConfig(messages, {}, {}).messages).toEqual([
      {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            type: "function",
            id: "1",
            function: { name: "search_files", arguments: "{}" },
          },
        ],
      },
    ]);
  });
});
