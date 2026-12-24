import { ChatMessage } from "@/database/chat/types";
import { aiError, aiInfo } from "@/shared/ai/log";
import type {
  CompletionOutput,
  CompletionTimings,
  GenerateOptions as EngineGenerateOptions,
  Message,
  StreamEvent,
  ToolDefinitionForEngine,
  ToolResultForEngine,
} from "@/shared/ai/text-generation";
import { getTextEngine } from "@/shared/ai/text-generation";
import { generateUUID } from "@/shared/random-id";
import { useCallback, useMemo, useRef, useState } from "react";

export interface StreamingMessage extends ChatMessage {
  _isStreaming: true;
  /** Waiting for a tool, such as the web search, before writing on. */
  _isUsingTool?: boolean;
}

/** What the model reads of a message. */
type PromptMessage = Pick<
  ChatMessage,
  "role" | "content" | "tool_calls" | "tool_call_id"
>;

/** What the app decided before the model: its own answer, or a new prompt. */
export type Prepared =
  | { answer: string }
  | {
      messages: PromptMessage[];
      tools?: ToolDefinitionForEngine[];
      enableThinking?: boolean;
    };

interface GenerateOptions {
  /** The conversation itself, without what was added only to this prompt. */
  history?: readonly PromptMessage[];
  conversationId: string;
  modelId: string;
  /** Runs with the message already on the screen, and can be cancelled. */
  prepare?: () => Promise<Prepared>;
  enableThinking: boolean;
  tools?: ToolDefinitionForEngine[];
  onUpdate?: (content: string, reasoning: string) => void;
  onComplete?: (
    content: string,
    reasoning?: string,
    messageId?: string,
    timings?: CompletionTimings | null,
  ) => void;
  onError?: (
    code: string,
    partialContent?: string,
    partialReasoning?: string,
    messageId?: string,
  ) => void;
  onToolCall?: (
    name: string,
    params: Record<string, unknown>,
  ) => Promise<ToolResultForEngine | null>;
}

export function useStreamingGeneration() {
  const [streaming, setStreaming] = useState<StreamingMessage | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  /** Oldest messages the model did not read in the last request. */
  const [cut, setCut] = useState({ conversationId: "", messages: 0 });

  const abortRef = useRef<AbortController | null>(null);
  const clearStreamingState = useCallback(() => {
    setStreaming(null);
    setIsGenerating(false);
  }, []);

  const generate = useCallback(
    async (messages: PromptMessage[], options: GenerateOptions) => {
      const abortController = new AbortController();
      abortRef.current = abortController;
      // A cancelled request may still be ending when the next one starts
      const contentRef = { current: "" };
      const reasoningRef = { current: "" };

      const messageId = generateUUID();
      const base = createStreamingBase(messageId);
      setIsGenerating(true);
      setStreaming(base);

      const prepared = await prepare(messages, options);
      if (abortController.signal.aborted) {
        onAborted(messageId, contentRef, reasoningRef, options);
        return;
      }
      if ("answer" in prepared) {
        abortRef.current = null;
        clearStreamingState();
        options.onComplete?.(prepared.answer, undefined, messageId, null);
        return;
      }

      const result = await getTextEngine().generate(
        toEngineMessages(prepared.messages),
        buildEngineOptions(
          {
            ...options,
            tools: prepared.tools,
            enableThinking: prepared.enableThinking ?? options.enableThinking,
          },
          abortController,
          base,
          contentRef,
          reasoningRef,
          setStreaming,
          setCut,
        ),
      );

      if (abortController.signal.aborted) {
        onAborted(messageId, contentRef, reasoningRef, options);
        return;
      }
      abortRef.current = null;
      if (!result.success) {
        onFailed(
          result.error,
          messageId,
          contentRef,
          reasoningRef,
          options,
          clearStreamingState,
        );
        return;
      }
      onCompleted(
        result.data,
        messageId,
        contentRef,
        reasoningRef,
        options,
        clearStreamingState,
      );
    },
    [clearStreamingState],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    clearStreamingState();
  }, [clearStreamingState]);

  return useMemo(
    () => ({
      streaming,
      isGenerating,
      cut,
      generate,
      cancel,
      clearStreamingState,
    }),
    [streaming, isGenerating, cut, generate, cancel, clearStreamingState],
  );
}

// ─── Pure helpers ───

/** A failure of the app must not leave the person without an answer. */
async function prepare(
  messages: PromptMessage[],
  options: GenerateOptions,
): Promise<Prepared> {
  const unchanged = { messages, tools: options.tools };
  try {
    return (await options.prepare?.()) ?? unchanged;
  } catch (error) {
    aiError("INFERENCE:ui:prepare", (error as Error)?.name ?? "unknown");
    return unchanged;
  }
}

function createStreamingBase(messageId: string): StreamingMessage {
  return {
    id: messageId,
    role: "assistant",
    content: "",
    createdAt: new Date().toISOString(),
    _isStreaming: true,
  };
}

function toEngineMessages(messages: readonly PromptMessage[]): Message[] {
  return messages.map((m) => ({
    role: m.role,
    content: m.content,
    ...(m.tool_calls?.length
      ? {
          tool_calls: m.tool_calls.map((tc) => ({
            id: tc.id ?? "",
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments,
            },
          })),
        }
      : {}),
    ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
  }));
}

function buildEngineOptions(
  options: GenerateOptions,
  abortController: AbortController,
  base: StreamingMessage,
  contentRef: { current: string },
  reasoningRef: { current: string },
  setStreaming: (msg: StreamingMessage) => void,
  setCut: (cut: { conversationId: string; messages: number }) => void,
): EngineGenerateOptions {
  const { conversationId } = options;
  return {
    conversationId,
    history: options.history && toEngineMessages(options.history),
    enableThinking: options.enableThinking,
    abortSignal: abortController.signal,
    tools: options.tools,
    maxToolIterations: 3,
    onToolCall: options.onToolCall
      ? async (name, params) => {
          if (abortController.signal.aborted) return null;
          return (await options.onToolCall?.(name, params)) ?? null;
        }
      : undefined,
    onEvent: (event) => {
      if (abortController.signal.aborted) return;
      if (event.type === "context") {
        setCut({ conversationId, messages: event.cutMessages });
      }
      handleStreamEvent(
        event,
        base,
        contentRef,
        reasoningRef,
        setStreaming,
        options.onUpdate,
      );
    },
    onToolExecutionStart: () => {
      setStreaming({
        ...base,
        content: contentRef.current,
        reasoning_content: reasoningRef.current || undefined,
        _isUsingTool: true,
      });
    },
  };
}

function handleStreamEvent(
  event: StreamEvent,
  base: StreamingMessage,
  contentRef: { current: string },
  reasoningRef: { current: string },
  setStreaming: (msg: StreamingMessage) => void,
  onUpdate?: (content: string, reasoning: string) => void,
): void {
  if (event.type === "text") contentRef.current += event.token;
  else if (event.type === "thinking") reasoningRef.current += event.token;
  else return;

  setStreaming({
    ...base,
    content: contentRef.current,
    reasoning_content: reasoningRef.current || undefined,
  });
  onUpdate?.(contentRef.current, reasoningRef.current);
}

function onAborted(
  messageId: string,
  contentRef: { current: string },
  reasoningRef: { current: string },
  options: GenerateOptions,
): void {
  aiInfo("INFERENCE:ui:aborted", `messageId=${messageId}`);
  options.onError?.(
    "ABORTED",
    contentRef.current,
    reasoningRef.current,
    messageId,
  );
}

function onFailed(
  error: { code: string; message: string },
  messageId: string,
  contentRef: { current: string },
  reasoningRef: { current: string },
  options: GenerateOptions,
  clearStreamingState: () => void,
): void {
  aiError("INFERENCE:ui:error", `messageId=${messageId} code=${error.code}`);
  clearStreamingState();
  options.onError?.(
    error.code,
    contentRef.current,
    reasoningRef.current,
    messageId,
  );
}

function onCompleted(
  data: CompletionOutput,
  messageId: string,
  contentRef: { current: string },
  reasoningRef: { current: string },
  options: GenerateOptions,
  clearStreamingState: () => void,
): void {
  clearStreamingState();
  aiInfo("INFERENCE:ui:complete", `messageId=${messageId}`, {
    messageId,
    timings: data.timings,
  });
  options.onComplete?.(
    data.text || contentRef.current,
    data.reasoning || reasoningRef.current || undefined,
    messageId,
    data.timings,
  );
}
