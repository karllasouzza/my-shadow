import { fail, ok, type Result } from "@/shared/utils/app-error";
import type { LlamaContext, NativeCompletionResult, TokenData } from "llama.rn";
import { aiDebug, aiInfo } from "../log";
import { STOP_RETRY_MS, STOP_WORDS } from "./constants";
import { ThinkTagParser } from "./think-tag-parser";
import { toToolCalls, type RawToolCall } from "./tool-execution";
import {
  CompletionOutput,
  CompletionTimings,
  ContextConfig,
  GenerateOptions,
  Message,
  StreamAccumulator,
  StreamEvent,
} from "./types";

function createAccumulator(): StreamAccumulator {
  return {
    text: "",
    reasoning: "",
    toolCalls: [],
    ttftMs: null,
    startTime: Date.now(),
  };
}

export function createStreamConfig(
  messages: readonly Message[],
  options: GenerateOptions,
  _config: ContextConfig,
  toolDefinitions?: unknown[],
): Record<string, unknown> {
  const streamConfig: Record<string, unknown> = {
    messages: messages.map((m) => ({
      role: m.role,
      content: m.content,
      ...(m.tool_calls && m.tool_calls.length > 0
        ? {
            // The chat template rejects a call that has no type
            tool_calls: m.tool_calls.map((call) => ({
              type: "function",
              ...call,
            })),
          }
        : {}),
      ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
    })),
    jinja: true,
    enable_thinking: options.enableThinking ?? false,
    thinking_forced_open: options.enableThinking ?? false,
    n_predict: options.maxTokens ?? 2048,
    temperature: options.temperature ?? 0.7,
    stop: STOP_WORDS,
    top_p: 0.95,
    top_k: 64,
    penalty_freq: 0.5,
    penalty_last_n: 64,
    flash_attn: _config.flash_attn,
  };

  if (toolDefinitions && toolDefinitions.length > 0) {
    streamConfig.tools = toolDefinitions;
    streamConfig.tool_choice = "auto";
    streamConfig.flash_attn = false;
  }

  return streamConfig;
}

/** Size of the prompt exactly as the model will receive it. */
export async function countPromptTokens(
  context: LlamaContext,
  messages: readonly Message[],
  options: GenerateOptions,
  toolDefinitions?: unknown[],
): Promise<number> {
  const params = createStreamConfig(messages, options, {}, toolDefinitions);
  const { prompt } = await context.getFormattedChat(
    params.messages as Parameters<LlamaContext["getFormattedChat"]>[0],
    null,
    params,
  );
  return (await context.tokenize(prompt)).tokens.length;
}

function processTokenChunk(
  tokenData: TokenData,
  accumulator: StreamAccumulator,
  thinkParser: ThinkTagParser,
  enableThinking: boolean,
  toolCallParser?: ThinkTagParser,
): StreamEvent[] {
  const events: StreamEvent[] = [];
  const token = tokenData.token ?? "";
  const reasoningContent = tokenData.reasoning_content ?? "";

  // Record TTFT on first token
  if (accumulator.ttftMs === null && (token || reasoningContent)) {
    accumulator.ttftMs = Date.now() - accumulator.startTime;
  }

  // Handle native reasoning_content field (model-native thinking)
  if (reasoningContent) {
    accumulator.reasoning += reasoningContent;
    events.push({ type: "thinking", token: reasoningContent });
  }

  // Split text into answer and <think> reasoning
  const visible = toolCallParser ? toolCallParser.parse(token).token : token;
  if (visible) {
    const parsed = enableThinking
      ? thinkParser.parse(visible)
      : { token: visible, reasoning: "" };
    events.push(...appendParsed(parsed, accumulator));
  }

  return events;
}

function appendParsed(
  parsed: { token: string; reasoning: string },
  accumulator: StreamAccumulator,
): StreamEvent[] {
  const events: StreamEvent[] = [];
  if (parsed.reasoning) {
    accumulator.reasoning += parsed.reasoning;
    events.push({ type: "thinking", token: parsed.reasoning });
  }
  if (parsed.token) {
    accumulator.text += parsed.token;
    events.push({ type: "text", token: parsed.token });
  }
  return events;
}

function collectOutput(
  accumulator: StreamAccumulator,
  result: Partial<NativeCompletionResult>,
): CompletionOutput {
  const raw = result.timings;
  const timings: CompletionTimings | null = raw
    ? {
        promptTokens: raw.prompt_n,
        // raw.cache_n counts the whole cache here, new tokens included
        cachedTokens: Math.max(
          0,
          (result.tokens_evaluated ?? 0) - raw.prompt_n,
        ),
        generatedTokens: raw.predicted_n,
        totalMs: raw.predicted_ms + raw.prompt_ms,
        tokensPerSecond: raw.predicted_ms
          ? (raw.predicted_n / raw.predicted_ms) * 1000
          : 0,
        timeToFirstToken: accumulator.ttftMs ?? 0,
      }
    : null;

  return {
    text: accumulator.text,
    reasoning: accumulator.reasoning || null,
    timings,
    toolCalls: accumulator.toolCalls,
  };
}

export async function runStream(
  context: LlamaContext,
  messages: readonly Message[],
  options: GenerateOptions,
  config: ContextConfig,
  toolDefinitions?: unknown[],
  /** Tokens left in the cache, also when the request was cancelled. */
  onCacheSize?: (tokens: number) => void,
): Promise<Result<CompletionOutput>> {
  const accumulator = createAccumulator();
  const thinkParser = new ThinkTagParser();
  // The person should not see the raw text of a call
  const toolCallParser = toolDefinitions?.length
    ? new ThinkTagParser("<tool_call>", "</tool_call>")
    : undefined;
  const streamConfig = createStreamConfig(
    messages,
    options,
    config,
    toolDefinitions,
  );
  const enableThinking = options.enableThinking ?? false;

  aiDebug("STREAM:start", `messages=${messages.length}`, {
    enableThinking,
    maxTokens: options.maxTokens ?? 2048,
  });

  try {
    let retry: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      void context.stopCompletion();
      // A stop that comes just before the native call starts is lost
      retry ??= setInterval(() => void context.stopCompletion(), STOP_RETRY_MS);
    };
    options.abortSignal?.addEventListener("abort", stop, { once: true });

    const result = await context
      .completion(streamConfig, (tokenData) => {
        if (options.abortSignal?.aborted) return;

        const events = processTokenChunk(
          tokenData,
          accumulator,
          thinkParser,
          enableThinking,
          toolCallParser,
        );

        for (const event of events) {
          options.onEvent?.(event);
        }
      })
      .finally(() => {
        clearInterval(retry);
        options.abortSignal?.removeEventListener("abort", stop);
      });
    onCacheSize?.(result.tokens_cached ?? 0);

    if (options.abortSignal?.aborted) {
      return fail("ABORTED", "Generation aborted");
    }

    // Release text held back while waiting for the rest of a tag
    const held = toolCallParser?.flush().token;
    if (held) {
      const parsed = enableThinking
        ? thinkParser.parse(held)
        : { token: held, reasoning: "" };
      for (const event of appendParsed(parsed, accumulator)) {
        options.onEvent?.(event);
      }
    }
    for (const event of appendParsed(thinkParser.flush(), accumulator)) {
      options.onEvent?.(event);
    }

    // While the model writes, llama.rn repeats the unfinished call at every
    // token, each time with a new id. Only the final result has the real one.
    accumulator.toolCalls = toToolCalls(
      result.tool_calls as RawToolCall[] | undefined,
    );

    const output = collectOutput(accumulator, result);

    aiInfo("STREAM:done", `tokens=${output.timings?.generatedTokens ?? 0}`, {
      cachedTokens: output.timings?.cachedTokens,
      promptTokens: output.timings?.promptTokens,
      textLen: output.text.length,
      toolCalls: output.toolCalls.length,
      hasReasoning: !!output.reasoning,
    });

    options.onEvent?.({ type: "done", output });
    return ok(output);
  } catch (error) {
    if (
      options.abortSignal?.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return fail("ABORTED", "Generation aborted");
    }

    aiDebug("STREAM:error", `${(error as Error)?.message}`);
    return fail("GENERATION_FAILED", "Stream completion failed", error);
  }
}
