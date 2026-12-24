import type { MMKV } from "react-native-mmkv";
import type { ChatConversation } from "./types";

/** Legend State keeps sync metadata next to the table, under this suffix. */
const METADATA_SUFFIX = "__m";

const WIPE_KEY = "__wipe";
/** Larger than one memory page (4 or 16 KB), the least trim() leaves behind. */
const WIPE_SIZE = 64 * 1024;

type Storage = Pick<
  MMKV,
  "contains" | "getString" | "set" | "remove" | "trim"
>;

interface PersistedChat {
  conversations?: Record<string, ChatConversation>;
  [key: string]: unknown;
}

const lastChange = (c: ChatConversation) =>
  new Date(c.updatedAt || c.createdAt).getTime();

/** Keeps every conversation; on the same ID, the most recently updated wins. */
function mergeChats(legacy: PersistedChat, current: PersistedChat) {
  const conversations = { ...legacy.conversations };
  for (const [id, conversation] of Object.entries(
    current.conversations ?? {},
  )) {
    const old = conversations[id];
    if (!old || !(lastChange(old) > lastChange(conversation))) {
      conversations[id] = conversation;
    }
  }
  return { ...legacy, ...current, conversations };
}

function parseChat(raw: string): PersistedChat | null {
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

/**
 * MMKV files are append-only: after remove() and trim(), the old text is still
 * readable in the first page. Writing filler over it erases it. WIPE_KEY exists
 * from before the removal until the filler is written, so that the next launch
 * can finish an interrupted wipe.
 */
function removeAndWipe(storage: Storage, keys: string[]) {
  storage.set(WIPE_KEY, "pending");
  keys.forEach((key) => storage.remove(key));
  storage.trim();
  storage.set(WIPE_KEY, "0".repeat(WIPE_SIZE));
  storage.remove(WIPE_KEY);
  storage.trim();
}

/**
 * Moves the chats saved in plain text by older versions to encrypted storage.
 * The original is only erased after the encrypted copy was read back intact,
 * so it can be interrupted at any point and run again on the next launch.
 */
export function migrateLegacyChats(
  legacy: Storage,
  encrypted: Storage,
  table: string,
): void {
  const raw = legacy.getString(table);
  if (raw === undefined) {
    if (legacy.contains(WIPE_KEY)) removeAndWipe(legacy, []);
    return;
  }

  const legacyChat = parseChat(raw);
  if (!legacyChat) {
    console.error("[chat] Legacy chats are unreadable; left untouched");
    return;
  }

  const currentRaw = encrypted.getString(table);
  let next = raw;
  if (currentRaw !== undefined) {
    const current = parseChat(currentRaw);
    if (!current) throw new Error("Encrypted chats are unreadable");
    next = JSON.stringify(mergeChats(legacyChat, current));
  }

  encrypted.set(table, next);
  if (encrypted.getString(table) !== next) {
    throw new Error("Encrypted copy of the chats does not match the original");
  }

  const metadataKey = table + METADATA_SUFFIX;
  const metadata = legacy.getString(metadataKey);
  if (metadata !== undefined && !encrypted.contains(metadataKey)) {
    encrypted.set(metadataKey, metadata);
  }

  removeAndWipe(legacy, [table, metadataKey]);
}
