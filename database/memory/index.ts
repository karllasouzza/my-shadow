import { type Observable, observable } from "@legendapp/state";
import { observablePersistMMKV } from "@legendapp/state/persist-plugins/mmkv";
import { synced } from "@legendapp/state/sync";
import { createMMKV, type Configuration } from "react-native-mmkv";
import { getOrCreateVault } from "../vault";
import type { MemoryState } from "./types";

const MEMORY_TABLE = "memories";

/** Null when it cannot be encrypted: memories are never written in plain text. */
function openMemoryPersistence() {
  try {
    const { storageId, encryptionKey } = getOrCreateVault("memory");
    const config: Configuration = {
      id: storageId,
      encryptionKey,
      encryptionType: "AES-256",
    };
    if (!createMMKV(config).isEncrypted) {
      throw new Error("Memory storage was opened without encryption");
    }
    return observablePersistMMKV(config);
  } catch (error) {
    console.error("[memory] Could not open encrypted storage:", error);
    return null;
  }
}

const persistence = openMemoryPersistence();

/** False when the encrypted storage failed to open. Memory is then off. */
export const isMemoryAvailable = persistence !== null;

const memoryState$ = observable(
  synced({
    initial: { enabled: true, items: {}, suggestions: {}, refused: [] },
    persist: persistence
      ? { name: MEMORY_TABLE, plugin: persistence, retrySync: true }
      : undefined,
  }),
) as unknown as Observable<MemoryState>;

export default memoryState$;
