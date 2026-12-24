import { Observable, observable } from "@legendapp/state";
import { synced } from "@legendapp/state/sync";

import { openChatPersistence } from "./storage";
import { ChatConversation } from "./types";

interface IChatState {
  conversations: Record<string, ChatConversation>;
  lastModelId: string | null;
  lastWhisperModelId: string | null;
  isReasoningEnabled?: boolean;
}

const CHAT_TABLE = "chat_conversations";

const chatPersistence = openChatPersistence(CHAT_TABLE);

/** False when encrypted storage failed to open and chats are in memory only. */
export const areChatsPersisted = chatPersistence !== null;

const chatState$: Observable<IChatState> = observable(
  synced({
    initial: {
      conversations: {},
      lastModelId: null,
      lastWhisperModelId: null,
      isReasoningEnabled: false,
    },
    persist: chatPersistence
      ? {
          name: CHAT_TABLE,
          plugin: chatPersistence,
          retrySync: true,
        }
      : undefined,
  }),
) as Observable<IChatState>;

export default chatState$;
