import type { CompletionTimings } from "@/shared/ai/text-generation/types";
import type { Risk } from "@/shared/safety";
import type { ToolCall } from "llama.rn";

export type MessageRole = "system" | "user" | "assistant" | "tool";

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  reasoning_content?: string;
  timings?: CompletionTimings;
  modelId?: string;
  errorCode?: string;
  /** Memories the model read to write this answer. */
  memoryIds?: string[];
  /** Documents that this answer wrote, changed or showed. */
  documentIds?: string[];
  /** The app answered with help, and not the model. */
  helpRisk?: Risk;
  /** The cat brought it up in a call. It answers nothing. */
  isProactive?: boolean;
  createdAt: string;
  updatedAt?: string;
  _isStreaming?: boolean;
  /** Tool call ID (for role: "tool" messages linking to the tool call) */
  tool_call_id?: string;
  /** Tool calls made by the assistant (for role: "assistant" messages) */
  tool_calls?: ToolCall[];
}

export interface ChatConversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  lastModelUsedId?: string;
  lastMessage?: string;
  createdAt: string;
  updatedAt?: string;
}
