import {
  editDocument,
  findDocument,
  listDocuments,
  readDocument,
  writeDocument,
  type DocumentFailure,
  type DocumentResult,
} from "@/shared/documents";
import type { ToolRegistration, ToolResult } from "../types";
import { toolFail, toolOk } from "../types";

export const DOCUMENT_TOOLS: readonly string[] = [
  "write_document",
  "read_document",
  "edit_document",
];

const MAX_LISTED = 20;

const FAILURES: Record<DocumentFailure, string> = {
  unavailable: "The notebook could not be opened. Answer without it.",
  empty: "Send the title and the text.",
  too_long: "The document is full. Continue in another one, with a new title.",
  full: "The notebook is full. The user has to delete a document first.",
  not_found: "There is no document with this title.",
  text_not_found: "This excerpt is not in the document. Copy it exactly.",
};

const text = (params: Record<string, unknown>, name: string): string =>
  String(params[name] ?? "");

function notFound(): ToolResult {
  const titles = listDocuments()
    .slice(0, MAX_LISTED)
    .map(({ title }) => title);
  return toolFail(
    "NOT_FOUND",
    titles.length > 0
      ? `${FAILURES.not_found} Titles: ${titles.join("; ")}`
      : "There are no documents yet.",
  );
}

const saved = (result: DocumentResult): ToolResult =>
  result.ok
    ? toolOk({ saved: true, title: result.document.title })
    : toolFail("EXECUTION_FAILED", FAILURES[result.reason]);

/**
 * The notebook of the Sombra: long texts and summaries that do not fit in the
 * context of the model. The files of the phone are out of reach here.
 */
export const documentTools: readonly ToolRegistration[] = [
  {
    name: "write_document",
    description:
      "Save a text in your notebook: a story, a summary, a list, notes. Creates the document or adds to its end.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short title" },
        text: { type: "string", description: "Full text to save" },
      },
      required: ["title", "text"],
    },
    handler: async (params, context) =>
      saved(
        writeDocument({
          title: text(params, "title"),
          text: text(params, "text"),
          conversationId: context?.conversationId ?? "",
        }),
      ),
  },
  {
    name: "read_document",
    description:
      "Read a document of your notebook. Without a title, lists the titles.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        about: { type: "string", description: "Subject to find inside it" },
        part: { type: "number", minimum: 1, default: 1 },
      },
    },
    handler: async (params, context) => {
      const title = text(params, "title");
      if (!title.trim()) {
        const documents = listDocuments().slice(0, MAX_LISTED);
        return toolOk({ titles: documents.map((d) => d.title) });
      }
      const document = findDocument(title, context?.conversationId);
      if (!document) return notFound();
      return toolOk({
        title: document.title,
        ...readDocument(document.id, {
          about: text(params, "about"),
          part: Number(params["part"] ?? 1),
        }),
      });
    },
  },
  {
    name: "edit_document",
    description:
      "Change an excerpt of a document of your notebook. Without old_text, replaces the whole text.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        old_text: { type: "string", description: "Exact excerpt to change" },
        new_text: { type: "string" },
      },
      required: ["title", "new_text"],
    },
    handler: async (params, context) => {
      const document = findDocument(
        text(params, "title"),
        context?.conversationId,
      );
      if (!document) return notFound();
      return saved(
        editDocument(document.id, {
          find: text(params, "old_text"),
          text: text(params, "new_text"),
        }),
      );
    },
  },
];
