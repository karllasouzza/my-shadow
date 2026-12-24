import documents$, {
  areDocumentsAvailable,
  removeDocument,
  saveDocument,
} from "@/database/documents";
import type { SombraDocument } from "@/database/documents/types";
import { readPart, type TextPart } from "@/shared/device-files/passages";
import { keywords, normalize } from "@/shared/memory/text";
import { generateUUID } from "@/shared/random-id";
import { batch } from "@legendapp/state";

export const MAX_DOCUMENTS = 200;
export const MAX_DOCUMENT_LENGTH = 50_000;
export const MAX_TITLE_LENGTH = 60;

export type DocumentFailure =
  | "unavailable"
  | "empty"
  | "too_long"
  | "full"
  | "not_found"
  | "text_not_found";

export type DocumentResult =
  | { ok: true; document: SombraDocument }
  | { ok: false; reason: DocumentFailure };

const fail = (reason: DocumentFailure): DocumentResult => ({
  ok: false,
  reason,
});

// ─── Reading ───

/** Every document, the last changed first. */
export function listDocuments(): SombraDocument[] {
  return Object.values(documents$.get() ?? {}).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export const getDocument = (id: string): SombraDocument | undefined =>
  documents$[id].get();

export const listDocumentsFrom = (conversationId: string): SombraDocument[] =>
  listDocuments().filter((d) => d.conversationId === conversationId);

/** The part about a subject, or the one with that number, counted from 1. */
export function readDocument(
  id: string,
  { about = "", part = 1 }: { about?: string; part?: number } = {},
): TextPart | undefined {
  const document = documents$[id].peek();
  return document && readPart(document.text, keywords(about), part);
}

// ─── Writing ───

/** Keeps the text of before the change, to undo it. */
function change(document: SombraDocument, text: string): DocumentResult {
  if (!areDocumentsAvailable) return fail("unavailable");
  if (!text.trim()) return fail("empty");
  if (text.length > MAX_DOCUMENT_LENGTH) return fail("too_long");
  const changed: SombraDocument = {
    ...document,
    text,
    previousText: document.text,
    updatedAt: new Date().toISOString(),
  };
  saveDocument(changed);
  return { ok: true, document: changed };
}

function freeTitle(title: string): string {
  const taken = new Set(listDocuments().map((d) => normalize(d.title)));
  let free = title;
  for (let n = 2; taken.has(normalize(free)); n++) free = `${title} (${n})`;
  return free;
}

export function createDocument(input: {
  title: string;
  text: string;
  conversationId: string;
}): DocumentResult {
  if (!areDocumentsAvailable) return fail("unavailable");
  const title = input.title.replace(/\s+/g, " ").trim();
  const text = input.text.trim();
  if (!title || !text) return fail("empty");
  if (text.length > MAX_DOCUMENT_LENGTH) return fail("too_long");
  if (listDocuments().length >= MAX_DOCUMENTS) return fail("full");

  const now = new Date().toISOString();
  const document: SombraDocument = {
    id: generateUUID(),
    title: freeTitle(title.slice(0, MAX_TITLE_LENGTH).trim()),
    text,
    conversationId: input.conversationId,
    createdAt: now,
    updatedAt: now,
  };
  saveDocument(document);
  return { ok: true, document };
}

/** Adds to the end. Text that is already there, as after a retry, is not repeated. */
export function appendToDocument(
  id: string,
  text: string,
  separator = "\n\n",
): DocumentResult {
  const document = documents$[id].peek();
  if (!document) return fail("not_found");
  const added = text.trim();
  if (!added) return fail("empty");
  if (document.text.endsWith(added)) return { ok: true, document };
  return change(document, `${document.text}${separator}${added}`);
}

/**
 * Adds to the document with this title in the same conversation, or creates
 * one. It never replaces what was written.
 */
export function writeDocument(input: {
  title: string;
  text: string;
  conversationId: string;
}): DocumentResult {
  const wanted = normalize(input.title);
  const existing = listDocumentsFrom(input.conversationId).find(
    (document) => normalize(document.title) === wanted,
  );
  return existing
    ? appendToDocument(existing.id, input.text)
    : createDocument(input);
}

/** Changes one excerpt, or the whole text when no excerpt is given. */
export function editDocument(
  id: string,
  { find = "", text }: { find?: string; text: string },
): DocumentResult {
  const document = documents$[id].peek();
  if (!document) return fail("not_found");
  const excerpt = find.trim();
  if (!excerpt) return change(document, text.trim());
  const at = document.text.toLowerCase().indexOf(excerpt.toLowerCase());
  if (at < 0) return fail("text_not_found");
  return change(
    document,
    document.text.slice(0, at) +
      text.trim() +
      document.text.slice(at + excerpt.length),
  );
}

/** Goes back to the text before the last change. Again, it returns. */
export function undoDocumentChange(id: string): DocumentResult {
  const document = documents$[id].peek();
  if (!document) return fail("not_found");
  return document.previousText === undefined
    ? { ok: true, document }
    : change(document, document.previousText);
}

// ─── Deleting ───

export const deleteDocument = (id: string): void => removeDocument(id);

/** Deletes what was written in a conversation. Returns how many documents. */
export function deleteDocumentsFrom(conversationId: string): number {
  const documents = listDocumentsFrom(conversationId);
  batch(() => documents.forEach(({ id }) => removeDocument(id)));
  return documents.length;
}
