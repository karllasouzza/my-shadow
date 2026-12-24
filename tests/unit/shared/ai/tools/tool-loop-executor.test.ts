import type { Result } from "@/shared/utils/app-error";
import { beforeEach, describe, expect, it, mock } from "bun:test";
import type {
  CompletionOutput,
  GenerateOptions,
  Message,
  ToolCall,
} from "@/shared/ai/text-generation/types";

type CompletionFunction = (
  messages: readonly Message[],
) => Promise<Result<CompletionOutput>>;

mock.module("@/shared/random-id", () => ({
  generateUUID: () => crypto.randomUUID(),
}));

const { runToolPipeline } =
  await import("@/shared/ai/text-generation/tool-execution");

// Helper factories
function makeToolCall(
  name: string,
  params: Record<string, unknown>,
  id?: string,
): ToolCall {
  return {
    id: id ?? `call_${Math.random().toString(36).slice(2, 10)}`,
    function: {
      name,
      arguments: JSON.stringify(params),
    },
  };
}

function makeCompletionOutput(
  text: string,
  toolCalls: ToolCall[] = [],
): CompletionOutput {
  return { text, reasoning: null, timings: null, toolCalls };
}

function makeOptions(
  overrides: Partial<GenerateOptions> = {},
): GenerateOptions {
  return {
    onToolCall: mock(async () => ({ success: true, data: { result: "ok" } })),
    ...overrides,
  };
}

/**
 * Creates a stateful completion mock that:
 * - 1st call: returns tool_calls (triggers tool execution)
 * - 2nd+ call: returns final text (no more tools)
 */
function makeSingleIterationComplete(toolCalls: ToolCall[], finalText = "") {
  let callIndex = 0;
  return mock(async () => {
    callIndex++;
    if (callIndex === 1) {
      return {
        success: true as const,
        data: makeCompletionOutput("", toolCalls),
      };
    }
    return {
      success: true as const,
      data: makeCompletionOutput(finalText || `Final response (#${callIndex})`),
    };
  }) as CompletionFunction;
}

describe("runToolPipeline", () => {
  let mockOnToolCall: any;

  beforeEach(() => {
    mockOnToolCall = mock(async () => ({
      success: true,
      data: { result: "ok" },
    }));
  });

  // ============ CORE FUNCTIONALITY ============

  it("executes single tool call correctly", async () => {
    const complete = makeSingleIterationComplete([
      makeToolCall("test_tool", { query: "hello" }),
    ]);

    const result = await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(result.success).toBe(true);
    expect(mockOnToolCall).toHaveBeenCalledWith("test_tool", { query: "hello" });
  });

  it("returns final text from completion when no tool calls", async () => {
    const complete = mock(async () => ({
      success: true as const,
      data: makeCompletionOutput("Hello, world!"),
    })) as CompletionFunction;

    const result = await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(result.success).toBe(true);
    expect((result as any).data.text).toBe("Hello, world!");
    expect(mockOnToolCall).not.toHaveBeenCalled();
  });

  it("executes multiple tool calls in same iteration", async () => {
    const complete = makeSingleIterationComplete([
      makeToolCall("tool_a", { id: 1 }),
      makeToolCall("tool_b", { id: 2 }),
      makeToolCall("tool_c", { id: 3 }),
    ]);

    mockOnToolCall.mockImplementation(async (name: string) => {
      return { success: true, data: { name } };
    });

    const result = await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(result.success).toBe(true);
    expect(mockOnToolCall).toHaveBeenCalledTimes(3);
  });

  it("executes multiple iterations when tools return tool calls", async () => {
    let callCount = 0;
    const complete = mock(async () => {
      callCount++;
      if (callCount <= 2) {
        return {
          success: true as const,
          data: makeCompletionOutput(`iteration_${callCount}`, [
            makeToolCall("search", { q: `query_${callCount}` }),
          ]),
        };
      }
      return {
        success: true as const,
        data: makeCompletionOutput("Final answer"),
      };
    }) as CompletionFunction;

    mockOnToolCall.mockImplementation(async (_name: string, params: any) => {
      return { success: true, data: { result: params } };
    });

    const result = await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(result.success).toBe(true);
    expect((result as any).data.text).toBe("Final answer");
    expect(mockOnToolCall).toHaveBeenCalledTimes(2);
  });

  it("answers with the results of the last tool round", async () => {
    let callCount = 0;
    const complete = mock(async () => ({
      success: true as const,
      data:
        ++callCount <= 2
          ? makeCompletionOutput("", [makeToolCall("search", {})])
          : makeCompletionOutput("Final answer"),
    })) as CompletionFunction;

    const result = await runToolPipeline(
      [],
      makeOptions({ onToolCall: mockOnToolCall, maxToolIterations: 2 }),
      complete,
    );

    expect((result as any).data.text).toBe("Final answer");
    expect(mockOnToolCall).toHaveBeenCalledTimes(2);
  });

  // ============ ERROR HANDLING ============

  it("continues execution when a tool fails", async () => {
    const complete = makeSingleIterationComplete([
      makeToolCall("ok_tool", {}),
      makeToolCall("fail_tool", {}),
      makeToolCall("ok_tool_2", {}),
    ]);

    mockOnToolCall.mockImplementation((name: string) => {
      if (name === "fail_tool") {
        return Promise.resolve({ success: false, error: "Expected failure" });
      }
      return Promise.resolve({ success: true, data: { success: true } });
    });

    const result = await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(result.success).toBe(true);
    expect(mockOnToolCall).toHaveBeenCalledTimes(3);
  });

  it("handles completion failure on first iteration", async () => {
    const complete = mock(async () => ({
      success: false as const,
      error: { code: "GENERATION_FAILED", message: "Model error" },
    })) as CompletionFunction;

    const result = await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(result.success).toBe(false);
    expect((result as any).error.code).toBe("GENERATION_FAILED");
  });

  // ============ ABORT SIGNAL ============

  it("respects abort signal mid-execution", async () => {
    const abortController = new AbortController();

    const complete = mock(async () => {
      await new Promise((r) => setTimeout(r, 50));
      return {
        success: true as const,
        data: makeCompletionOutput("", [makeToolCall("slow", {})]),
      };
    }) as CompletionFunction;

    mockOnToolCall.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 100));
      return { success: true, data: {} };
    });

    setTimeout(() => abortController.abort(), 20);

    const result = await runToolPipeline(
      [],
      makeOptions({
        onToolCall: mockOnToolCall,
        abortSignal: abortController.signal,
      }),
      complete,
    );

    expect(result.success).toBe(false);
    expect((result as any).error.code).toBe("ABORTED");
  });

  // ============ MESSAGE HISTORY ============

  it("injects assistant message with tool_calls before tool results", async () => {
    const complete = makeSingleIterationComplete([
      makeToolCall("test", {}),
    ]);

    const history: Message[] = [
      { role: "user", content: "hi" },
    ];

    await runToolPipeline(history, makeOptions({ onToolCall: mockOnToolCall }), complete);

    // Verify that complete was called with updated history on second iteration
    expect(complete).toHaveBeenCalledTimes(2);
    const secondCallHistory = (complete as any).mock.calls[1][0] as Message[];
    expect(secondCallHistory).toHaveLength(3);
    expect(secondCallHistory[1].role).toBe("assistant");
    expect(secondCallHistory[1].tool_calls).toBeDefined();
    expect(secondCallHistory[2].role).toBe("tool");
    expect(secondCallHistory[2].tool_call_id).toBeDefined();
  });

  // ============ EDGE CASES ============

  it("handles empty tool calls gracefully", async () => {
    const complete = mock(async () => ({
      success: true as const,
      data: makeCompletionOutput("Direct response"),
    })) as CompletionFunction;

    const result = await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(result.success).toBe(true);
    expect((result as any).data.text).toBe("Direct response");
  });

  it("handles invalid JSON in tool call arguments", async () => {
    const toolCall: ToolCall = {
      id: "call_bad_json",
        function: {
        name: "bad_tool",
        arguments: "{invalid: json}",
      },
    };

    const complete = makeSingleIterationComplete([toolCall]);

    mockOnToolCall.mockImplementation(async (_name: string, params: any) => {
      return { success: true, data: { received: params } };
    });

    await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(mockOnToolCall).toHaveBeenCalledWith("bad_tool", {});
  });

  it("handles tool returning null (user declined)", async () => {
    const complete = makeSingleIterationComplete([makeToolCall("declined", {})]);

    mockOnToolCall.mockResolvedValue(null);

    const result = await runToolPipeline([], makeOptions({ onToolCall: mockOnToolCall }), complete);

    expect(result.success).toBe(true);
  });

  it("emits onToolExecutionStart callback", async () => {
    const onToolExecutionStart = mock(() => {});
    const complete = makeSingleIterationComplete([makeToolCall("test", {})]);

    await runToolPipeline(
      [],
      makeOptions({ onToolCall: mockOnToolCall, onToolExecutionStart }),
      complete,
    );

    expect(onToolExecutionStart).toHaveBeenCalledWith(["test"]);
  });
});
