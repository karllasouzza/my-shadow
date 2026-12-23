import {
  ObservablePersistMMKV,
  observablePersistMMKV,
} from "@legendapp/state/persist-plugins/mmkv";
import { createMMKV, type Configuration } from "react-native-mmkv";
import { migrateLegacyChats } from "./migrate-legacy";
import { getOrCreateChatVault } from "./vault";

/** Unencrypted file Legend State uses by default; still holds preferences. */
const LEGACY_STORAGE_ID = "obsPersist";

/**
 * Opens the encrypted chat storage, migrating older plain-text chats into it.
 *
 * Returns null when it cannot be opened (for example, the Keystore failed).
 * Chats must then stay in memory only: falling back to plain text would break
 * the privacy promise, and nothing already saved is changed.
 */
export function openChatPersistence(
  table: string,
): ObservablePersistMMKV | null {
  try {
    const { storageId, encryptionKey } = getOrCreateChatVault();
    const config: Configuration = {
      id: storageId,
      encryptionKey,
      encryptionType: "AES-256",
    };

    const encrypted = createMMKV(config);
    if (!encrypted.isEncrypted) {
      throw new Error("Chat storage was opened without encryption");
    }

    migrateLegacyChats(
      createMMKV({ id: LEGACY_STORAGE_ID }),
      encrypted,
      table,
    );

    return observablePersistMMKV(config);
  } catch (error) {
    console.error("[chat] Could not open encrypted storage:", error);
    return null;
  }
}
