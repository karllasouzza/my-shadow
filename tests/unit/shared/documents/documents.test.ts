import { beforeEach, describe, expect, it, mock } from "bun:test";

const data = new Map<string, string>();
const file = {
  isEncrypted: true,
  getAllKeys: () => [...data.keys()],
  getString: (key: string) => data.get(key),
  set: (key: string, value: string) => void data.set(key, value),
  remove: (key: string) => data.delete(key),
};
data.set("old", JSON.stringify({
  id: "old",
  title: "Guardado antes",
  text: "Texto antigo",
  conversationId: "c0",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
}));
data.set("broken", "{");

const createMMKV = mock((_config: Record<string, unknown>) => file);
mock.module("react-native-mmkv", () => ({ createMMKV }));
mock.module("@/database/vault", () => ({
  getOrCreateVault: (name: string) => ({
    storageId: `${name}-1`,
    encryptionKey: "k".repeat(32),
  }),
}));
mock.module("@/shared/random-id", () => ({
  generateUUID: () => crypto.randomUUID(),
}));

const docs = await import("@/shared/documents");
const { documentTools } = await import("@/shared/ai/tools/handlers/documents");
const loadedAtStart = docs.listDocuments();

function write(title: string, text: string, conversationId = "c1") {
  const result = docs.writeDocument({ title, text, conversationId });
  if (!result.ok) throw new Error(result.reason);
  return result.document;
}

const run = (
  name: string,
  params: Record<string, unknown>,
  conversationId = "c1",
) =>
  documentTools
    .find((tool) => tool.name === name)!
    .handler(params, { conversationId });

beforeEach(() => {
  for (const { id } of docs.listDocuments()) docs.deleteDocument(id);
});

describe("storage", () => {
  it("opens an encrypted file of its own", () => {
    expect(createMMKV).toHaveBeenCalledWith({
      id: "documents-1",
      encryptionKey: "k".repeat(32),
      encryptionType: "AES-256",
    });
  });

  it("loads what was saved, without the documents it cannot read", () => {
    expect(loadedAtStart.map((d) => d.title)).toEqual(["Guardado antes"]);
  });

  it("writes and deletes on the disk", () => {
    const { id } = write("Conto", "Era uma vez.");
    expect(JSON.parse(data.get(id)!).text).toBe("Era uma vez.");
    docs.deleteDocument(id);
    expect(data.has(id)).toBe(false);
  });
});

describe("writeDocument", () => {
  it("adds to the document of the same title in the conversation", () => {
    const first = write("O Gato e a Lua", "Parte um.");
    const second = write("o gato e a lua", "Parte dois.");
    expect(second.id).toBe(first.id);
    expect(second.text).toBe("Parte um.\n\nParte dois.");
  });

  it("does not touch a document of another conversation", () => {
    write("Resumo", "Da primeira.", "c1");
    const other = write("Resumo", "Da segunda.", "c2");
    expect(other.title).toBe("Resumo (2)");
    expect(docs.listDocumentsFrom("c1")[0].text).toBe("Da primeira.");
  });

  it("does not repeat the text when the answer is asked again", () => {
    write("Conto", "Era uma vez.");
    expect(write("Conto", "Era uma vez.").text).toBe("Era uma vez.");
  });

  it("refuses an empty text and one above the limit", () => {
    const input = { title: "Conto", conversationId: "c1" };
    expect(docs.writeDocument({ ...input, text: " " })).toEqual({
      ok: false,
      reason: "empty",
    });
    const text = "a".repeat(docs.MAX_DOCUMENT_LENGTH + 1);
    expect(docs.writeDocument({ ...input, text })).toEqual({
      ok: false,
      reason: "too_long",
    });
  });
});

describe("editDocument", () => {
  it("changes only the excerpt, and the change can be undone", () => {
    const { id } = write("Conto", "O gato era azul. Fim.");
    docs.editDocument(id, { find: "azul", text: "preto" });
    expect(docs.getDocument(id)?.text).toBe("O gato era preto. Fim.");
    docs.undoDocumentChange(id);
    expect(docs.getDocument(id)?.text).toBe("O gato era azul. Fim.");
  });

  it("changes nothing when the excerpt is not there", () => {
    const { id } = write("Conto", "O gato era azul.");
    expect(docs.editDocument(id, { find: "verde", text: "preto" })).toEqual({
      ok: false,
      reason: "text_not_found",
    });
    expect(docs.getDocument(id)?.text).toBe("O gato era azul.");
  });
});

it("deletes the documents of a conversation and keeps the others", () => {
  write("Um", "a", "c1");
  write("Dois", "b", "c1");
  write("Três", "c", "c2");
  expect(docs.deleteDocumentsFrom("c1")).toBe(2);
  expect(docs.listDocuments().map((d) => d.title)).toEqual(["Três"]);
});

describe("tools", () => {
  it("writes, finds by an approximate title and reads the part about a subject", async () => {
    const filler = Array.from(
      { length: 80 },
      (_, i) => `Linha ${i} sobre o quintal e as plantas da casa.`,
    ).join("\n");
    await run("write_document", {
      title: "História do gato Tobias",
      text: `${filler}\nNo farol, Tobias achou uma chave dourada.`,
    });

    const result = await run("read_document", {
      title: "gato Tobias",
      about: "chave dourada",
    });
    if (!result.success) throw new Error(result.error.message);
    const { text, part, parts } = result.data as Record<string, unknown>;
    expect(text).toContain("chave dourada");
    expect(part).toBe(parts);
    expect(String(text).length).toBeLessThan(2500);
  });

  it("lists the titles without a title", async () => {
    write("Lista de compras", "leite");
    expect(await run("read_document", {})).toMatchObject({
      success: true,
      data: { titles: ["Lista de compras"] },
    });
  });

  it("tells the titles that exist when it does not find one", async () => {
    write("Lista de compras", "leite");
    const result = await run("edit_document", {
      title: "viagem",
      new_text: "x",
    });
    expect(result).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
    if (!result.success) expect(result.error.message).toContain("Lista de compras");
  });
});
