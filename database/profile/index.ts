import { type Observable, observable } from "@legendapp/state";
import { observablePersistMMKV } from "@legendapp/state/persist-plugins/mmkv";
import { synced } from "@legendapp/state/sync";
import { createMMKV, type Configuration } from "react-native-mmkv";
import { getOrCreateVault } from "../vault";
import type { Profile } from "./types";

const PROFILE_TABLE = "profile";

/** Null when it cannot be encrypted: it is never written in plain text. */
function openProfilePersistence() {
  try {
    const { storageId, encryptionKey } = getOrCreateVault("profile");
    const config: Configuration = {
      id: storageId,
      encryptionKey,
      encryptionType: "AES-256",
    };
    if (!createMMKV(config).isEncrypted) {
      throw new Error("Profile storage was opened without encryption");
    }
    return observablePersistMMKV(config);
  } catch (error) {
    console.error("[profile] Could not open encrypted storage:", error);
    return null;
  }
}

const persistence = openProfilePersistence();

/** False when the encrypted storage failed to open. Nothing is then saved. */
export const isProfilePersisted = persistence !== null;

const profile$ = observable(
  synced({
    initial: {},
    persist: persistence
      ? { name: PROFILE_TABLE, plugin: persistence, retrySync: true }
      : undefined,
  }),
) as unknown as Observable<Profile>;

export default profile$;
