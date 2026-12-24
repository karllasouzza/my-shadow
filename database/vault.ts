import { getRandomBytes } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export interface Vault {
  /** ID of the encrypted MMKV file this key opens. */
  storageId: string;
  /** 32 ASCII characters: MMKV's AES-256 key length. */
  encryptionKey: string;
}

/** 6 random bits per character; 256 is a multiple of 64, so there is no bias. */
function randomString(length: number): string {
  return Array.from(getRandomBytes(length), (b) => ALPHABET[b & 63]).join("");
}

function parseVault(raw: string): Vault {
  const vault = JSON.parse(raw) as Partial<Vault>;
  if (!vault.storageId || vault.encryptionKey?.length !== 32) {
    throw new Error("Invalid vault entry");
  }
  return vault as Vault;
}

/**
 * Reads the encryption key of one storage from the Keychain/Keystore, creating it on
 * first use. Throws if secure storage is unavailable.
 *
 * MMKV discards the contents of a file opened with the wrong key. The file ID
 * is therefore created and stored with the key, so a new key always means a
 * new file and never touches one it cannot read.
 */
export function getOrCreateVault(name: string): Vault {
  const entry = `${name}_vault`;
  const existing = SecureStore.getItem(entry);
  if (existing !== null) return parseVault(existing);

  const vault: Vault = {
    storageId: `${name}-${randomString(12)}`,
    encryptionKey: randomString(32),
  };
  const raw = JSON.stringify(vault);
  SecureStore.setItem(entry, raw, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });

  // Android ignores a failed commit, and data written with a key that was not
  // saved would be unreadable on the next launch.
  if (SecureStore.getItem(entry) !== raw) {
    throw new Error("Encryption key was not persisted");
  }
  return vault;
}
