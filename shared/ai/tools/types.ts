import {
  fail,
  ok,
  type AppErrorCode,
  type Result,
} from "@/shared/utils/app-error";

// ─── Branded Types ───
export type ToolName = string & { readonly __brand: "ToolName" };

// ─── Result Type ───
export type ToolResult<T = unknown> = Result<T> & { readonly source?: string };

export function toolOk<T>(data: T, source?: string): ToolResult<T> {
  return source ? { ...ok(data), source } : ok(data);
}

export const toolFail: (
  code: AppErrorCode,
  message: string,
  cause?: unknown,
) => ToolResult<never> = fail;

// ─── JSON Schema ───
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

// ─── Tool Definition ───
export interface ToolRegistration {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: JSONSchemaObject;
  readonly handler: ToolHandler;
  readonly enabled?: boolean;
  /** The user must allow each execution. For tools that send data out. */
  readonly requiresConsent?: boolean;
}

export interface ToolDefinition {
  readonly name: ToolName;
  readonly description: string;
  readonly inputSchema: JSONSchemaObject;
  readonly handler: ToolHandler;
  readonly enabled: boolean;
  readonly requiresConsent?: boolean;
}

// ─── Tool Handler ───
export type ToolHandler = (
  params: Record<string, unknown>,
  context?: ExecutionContext,
) => Promise<ToolResult>;

// ─── Execution Context ───
export interface ExecutionContext {
  readonly signal?: AbortSignal;
  /** Without it, tools with `requiresConsent` are always declined. */
  readonly requestConsent?: (
    name: string,
    params: Record<string, unknown>,
  ) => Promise<boolean>;
}

// ─── Executor Config ───
export interface ExecutorConfig {
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly baseBackoffMs: number;
  readonly maxBackoffMs: number;
}

export const DEFAULT_EXECUTOR_CONFIG: ExecutorConfig = {
  timeoutMs: 30_000,
  maxRetries: 2,
  baseBackoffMs: 1000,
  maxBackoffMs: 5000,
} as const;

// ─── Llama Tool Format (for llama.rn integration) ───
export interface LlamaToolFormat {
  readonly type: "function";
  readonly function: {
    readonly name: string;
    readonly description: string;
    readonly parameters: JSONSchemaObject;
  };
}

export function toLlamaToolFormat(definition: ToolDefinition): LlamaToolFormat {
  return {
    type: "function",
    function: {
      name: definition.name,
      description: definition.description,
      parameters: definition.inputSchema,
    },
  };
}

// ─── Fetch URL Types ───
export interface FetchUrlOptions {
  readonly timeoutMs?: number;
  readonly maxSizeBytes?: number;
  readonly retryAttempts?: number;
  readonly headers?: Record<string, string>;
  readonly signal?: AbortSignal;
}

export interface FetchedPage {
  readonly html: string;
  readonly url: string;
  readonly statusCode: number;
  readonly contentType: string;
}

// ─── HTML Parser Types ───
export interface ParseHtmlOptions {
  readonly extractOnlySelector?: string;
  readonly removeSelectors?: readonly string[];
  readonly decodeEntities?: boolean;
  readonly normalizeWhitespace?: boolean;
  readonly maxTextLength?: number;
}

export interface ParsedContent {
  readonly title: string;
  readonly description: string;
  readonly text: string;
  readonly language: string;
  readonly images: readonly ImageInfo[];
  readonly videos: readonly VideoInfo[];
  readonly links: readonly LinkInfo[];
}

export interface ImageInfo {
  readonly src: string;
  readonly alt: string;
  readonly title: string;
  readonly width: string;
  readonly height: string;
}

export interface VideoInfo {
  readonly src: string;
  readonly type: string;
  readonly poster: string;
}

export interface LinkInfo {
  readonly href: string;
  readonly text: string;
}

// ─── Web Search Types ───
export interface SearchResult {
  readonly title: string;
  readonly url: string;
  readonly snippet: string;
}

export interface WebSearchParams {
  readonly query: string;
  readonly freshness?: "day" | "week" | "month" | "year";
  readonly count?: number;
}

// ─── HTTP Client Types ───
export interface HttpResponse<T> {
  readonly success: boolean;
  readonly status: number;
  readonly data: T | null;
  readonly error: string | null;
}

export interface HttpRequestOptions {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
  readonly headers?: Record<string, string>;
}
