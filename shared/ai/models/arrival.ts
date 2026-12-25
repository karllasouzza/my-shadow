import chatState$ from "@/database/chat";
import { observable } from "@legendapp/state";
import type { ModelType } from "./types";

/** Goes up with each chat model downloaded, for screens already open. */
export const chatModelArrivals$ = observable(0);

export function noteDownloadedModel(id: string, type: ModelType): void {
  if (type !== "gguf") return;
  // The chat loads the last model used, and there may be none yet
  if (!chatState$.lastModelId.peek()) chatState$.lastModelId.set(id);
  chatModelArrivals$.set((count) => count + 1);
}
