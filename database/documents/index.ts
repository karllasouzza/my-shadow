import { observable } from "@legendapp/state";
import { createMMKV, type MMKV } from "react-native-mmkv";
import { getOrCreateVault } from "../vault";
import type { SombraDocument } from "./types";

/** Null when it cannot be encrypted: documents are never written in plain text. */
function openStorage(): MMKV | null {
  try {
    const { storageId, encryptionKey } = getOrCreateVault("documents");
    const storage = createMMKV({
      id: storageId,
      encryptionKey,
      encryptionType: "AES-256",
    });
    if (!storage.isEncrypted) {
      throw new Error("Document storage was opened without encryption");
    }
    return storage;
  } catch (error) {
    console.error("[documents] Could not open encrypted storage:", error);
    return null;
  }
}

function readAll(storage: MMKV): Record<string, SombraDocument> {
  const documents: Record<string, SombraDocument> = {};
  for (const id of storage.getAllKeys()) {
    try {
      documents[id] = JSON.parse(storage.getString(id) ?? "");
    } catch {
      // The text stays out of the log. The other documents still open.
      console.error("[documents] Could not read a document");
    }
  }
  return documents;
}

const storage = openStorage();

/** False when the encrypted storage failed to open. */
export const areDocumentsAvailable = storage !== null;

const documents$ = observable<Record<string, SombraDocument>>(
  storage ? readAll(storage) : {},
);

/** To read and follow changes. To write, use the functions below. */
export default documents$;

/** One key for each document, so that a change does not write all of them. */
export function saveDocument(document: SombraDocument): void {
  if (!storage) return;
  storage.set(document.id, JSON.stringify(document));
  documents$[document.id].set(document);
}

export function removeDocument(id: string): void {
  storage?.remove(id);
  documents$[id].delete();
}
