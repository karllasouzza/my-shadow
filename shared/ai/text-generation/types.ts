import type { ContextParams } from "llama.rn";

// ─── Branded Types ───
export type ModelId = string & { readonly __brand: "ModelId" };

// ─── Error Types ───
export type EngineErrorCode =
  | "MODEL_NOT_LOADED"
  | "LOAD_FAILED"
  | "OOM"
  | "BUSY"
  | "MESSAGE_TOO_LONG"
  | "INSUFFICIENT_MEMORY"
  | "GENERATION_FAILED"
  | "ABORTED"
  | "EMPTY_RESPONSE"
  | "INVALID_CONFIG"
  | "UNKNOWN";

export interface EngineError {
  readonly code: EngineErrorCode;
  readonly message: string;
  readonly cause?: unknown;
}

// ─── Result Type ───
export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: EngineError };

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail(
  code: EngineErrorCode,
  message: string,
  cause?: unknown,
): Result<never> {
  return { ok: false, error: { code, message, cause } };
}

// ─── Stream Events (discriminated union) ───
export type StreamEvent =
  | { readonly type: "text"; readonly token: string }
  | { readonly type: "thinking"; readonly token: string }
  /** Sent before the answer: oldest messages the model will not read. */
  | { readonly type: "context"; readonly cutMessages: number }
  | { readonly type: "done"; readonly output: CompletionOutput }
  | { readonly type: "error"; readonly error: EngineError };

// ─── Tool Call Types ───
export interface ToolCall {
  readonly id: string;
  readonly function: {
    readonly name: string;
    readonly arguments: string;
  };
}

// ─── Completion Output ───
export interface CompletionOutput {
  readonly text: string;
  readonly reasoning: string | null;
  readonly timings: CompletionTimings | null;
  readonly toolCalls: readonly ToolCall[];
}

export interface CompletionTimings {
  /** Tokens read from the prompt, without the ones already in the cache. */
  readonly promptTokens: number;
  /** Tokens of the prompt reused from the cache; absent in old messages. */
  readonly cachedTokens?: number;
  readonly generatedTokens: number;
  readonly totalMs: number;
  readonly tokensPerSecond: number;
  readonly timeToFirstToken: number;
}

// ─── Engine State ───
export interface EngineState {
  readonly modelId: ModelId | null;
  readonly isLoaded: boolean;
  readonly isGenerating: boolean;
  readonly isToolUseSupported: boolean;
  readonly isThinkingSupported: boolean;
}

// ─── Generation Options ───
export interface GenerateOptions {
  /** Requests with the same id share the cache and the point of the cut. */
  readonly conversationId?: string;
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly enableThinking?: boolean;
  readonly abortSignal?: AbortSignal;
  readonly onEvent?: (event: StreamEvent) => void;
  readonly tools?: readonly ToolDefinitionForEngine[];
  readonly maxToolIterations?: number;
  readonly onToolCall?: (
    name: string,
    params: Record<string, unknown>,
  ) => Promise<ToolResultForEngine | null>;
  readonly onToolExecutionStart?: (toolNames: readonly string[]) => void;
}

// ─── Tool types used by the engine (imported from tools module later) ───
export interface ToolDefinitionForEngine {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: JSONSchemaObject;
}

export interface ToolResultForEngine {
  readonly success: boolean;
  readonly data?: unknown;
  readonly error?: string;
  readonly errorCode?: string;
}

export interface JSONSchemaObject {
  readonly type: "object";
  readonly properties: Record<string, JSONSchemaProperty>;
  readonly required?: readonly string[];
}

export interface JSONSchemaProperty {
  readonly type: string;
  readonly description?: string;
  readonly enum?: readonly string[];
  readonly default?: unknown;
  readonly minimum?: number;
  readonly maximum?: number;
}

// ─── Message Types ───
export type MessageRole = "system" | "user" | "assistant" | "tool";

export interface Message {
  readonly role: MessageRole;
  readonly content: string;
  readonly tool_calls?: readonly ToolCall[];
  readonly tool_call_id?: string;
}

// ─── Config Types ───
export type ContextConfig = Omit<ContextParams, "model">;
export interface LoadedModel {
  readonly id: ModelId;
  readonly config: ContextConfig;
  readonly isToolUseSupported: boolean;
  readonly isThinkingSupported: boolean;
}

// ─── Stream Accumulator State ───
export interface StreamAccumulator {
  text: string;
  reasoning: string;
  toolCalls: ToolCall[];
  ttftMs: number | null;
  startTime: number;
}
