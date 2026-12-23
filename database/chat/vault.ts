import { getRandomBytes } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

const VAULT_ENTRY = "chat_vault";
const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export interface ChatVault {
  /** ID of the encrypted MMKV file this key opens. */
  storageId: string;
  /** 32 ASCII characters: MMKV's AES-256 key length. */
  encryptionKey: string;
}

/** 6 random bits per character; 256 is a multiple of 64, so there is no bias. */
function randomString(length: number): string {
  return Array.from(getRandomBytes(length), (b) => ALPHABET[b & 63]).join("");
}

function parseVault(raw: string): ChatVault {
  const vault = JSON.parse(raw) as Partial<ChatVault>;
  if (!vault.storageId || vault.encryptionKey?.length !== 32) {
    throw new Error("Invalid chat vault entry");
  }
  return vault as ChatVault;
}

/**
 * Reads the chat encryption key from the Keychain/Keystore, creating it on
 * first use. Throws if secure storage is unavailable.
 *
 * MMKV discards the contents of a file opened with the wrong key. The file ID
 * is therefore created and stored with the key, so a new key always means a
 * new file and never touches one it cannot read.
 */
export function getOrCreateChatVault(): ChatVault {
  const existing = SecureStore.getItem(VAULT_ENTRY);
  if (existing !== null) return parseVault(existing);

  const vault: ChatVault = {
    storageId: `chat-${randomString(12)}`,
    encryptionKey: randomString(32),
  };
  const raw = JSON.stringify(vault);
  SecureStore.setItem(VAULT_ENTRY, raw, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });

  // Android ignores a failed commit, and data written with a key that was not
  // saved would be unreadable on the next launch.
  if (SecureStore.getItem(VAULT_ENTRY) !== raw) {
    throw new Error("Chat encryption key was not persisted");
  }
  return vault;
}
