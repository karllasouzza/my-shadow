import {
  MAX_TITLE_LENGTH,
  type DocumentFailure,
  type SombraDocument,
} from "@/shared/documents";
import { normalize } from "@/shared/memory/text";

export function documentSummary(count: number): string {
  if (count === 0) return "Nenhum guardado";
  return count === 1 ? "1 guardado" : `${count} guardados`;
}

/** Keeps the documents that contain every word typed, in any order. */
export function filterDocuments(
  documents: readonly SombraDocument[],
  query: string,
): SombraDocument[] {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return [...documents];
  return documents.filter((document) => {
    const text = normalize(`${document.title} ${document.text}`);
    return words.every((word) => text.includes(word));
  });
}

/** A title from the first line of a text, without the marks of Markdown. */
export function titleFrom(text: string): string {
  const line = text
    .split("\n")
    .map((l) => l.replace(/[*_#>`]/g, "").trim())
    .find(Boolean);
  if (!line) return "Sem título";
  if (line.length <= MAX_TITLE_LENGTH) return line;
  const cut = line.slice(0, MAX_TITLE_LENGTH - 1);
  const space = cut.lastIndexOf(" ");
  return `${space > 0 ? cut.slice(0, space) : cut}…`;
}

const FAILURES: Record<DocumentFailure, string> = {
  unavailable:
    "Não consegui abrir os documentos. Feche e abra o app para tentar de novo.",
  empty: "Não há texto para guardar.",
  too_long: "Esse texto é grande demais para um documento.",
  full: "Não cabem mais documentos. Apague algum para guardar outro.",
  not_found: "Esse documento não existe mais.",
  text_not_found: "Não achei esse trecho no documento.",
};

export const documentFailure = (reason: DocumentFailure): string =>
  FAILURES[reason];
