import { beforeEach, describe, expect, it, mock } from "bun:test";

interface Saved {
  id: string;
  title: string;
  text: string;
  conversationId: string;
}
let documents: Saved[] = [];
let isFull = false;
let problem = "";
mock.module("@/shared/documents", () => ({
  MAX_TITLE_LENGTH: 60,
  listDocumentsFrom: (id: string) =>
    documents.filter((d) => d.conversationId === id),
  createDocument(input: Omit<Saved, "id">) {
    if (problem) return { ok: false, reason: problem };
    const document = { ...input, id: `d${documents.length + 1}` };
    documents.push(document);
    return { ok: true, document };
  },
  appendToDocument(id: string, text: string) {
    if (isFull) return { ok: false, reason: "too_long" };
    const document = documents.find((d) => d.id === id)!;
    document.text += `\n\n${text}`;
    return { ok: true, document };
  },
}));

const { keepStory, lastStory } =
  await import("@/features/voice/service/keep-story");
const { storyTitle } = await import("@/features/voice/model/story-request");

const REQUEST = "Me conta uma história de um gato.";

beforeEach(() => {
  documents = [];
  isFull = false;
  problem = "";
});

describe("keep-story", () => {
  it("guarda a história e junta a continuação", () => {
    expect(keepStory(REQUEST, "Era uma vez.", "a")).toEqual({
      documentIds: ["d1"],
    });
    expect(documents[0]).toMatchObject({
      title: "História de um gato",
      conversationId: "a",
    });

    keepStory("Continua.", "Ele voltou.", "a", lastStory("a"));
    expect(documents.map(({ text }) => text)).toEqual([
      "Era uma vez.\n\nEle voltou.",
    ]);
  });

  it("acha a última história entre os documentos da conversa", () => {
    keepStory(REQUEST, "Era uma vez.", "a");
    documents.unshift({ ...documents[0], id: "x", title: "Lista de compras" });
    documents.unshift({ ...documents[0], id: "y", conversationId: "b" });
    expect(lastStory("a")?.id).toBe("d1");
    expect(lastStory("c")).toBeUndefined();
  });

  it("começa outro documento para uma história nova ou quando não cabe", () => {
    keepStory(REQUEST, "Era uma vez.", "a");
    keepStory(REQUEST, "Outro gato.", "a");
    expect(documents).toHaveLength(2);
    isFull = true;
    keepStory("Continua a história.", "Fim.", "a", lastStory("a"));
    expect(documents).toHaveLength(3);
  });

  it("diz quando não consegue guardar", () => {
    problem = "full";
    expect(keepStory(REQUEST, "Era uma vez.", "a").problem).toContain(
      "Não cabem mais documentos",
    );
    problem = "unavailable";
    expect(keepStory(REQUEST, "Era uma vez.", "a")).toEqual({});
  });

  it("dá nome à história pelo pedido", () => {
    expect(storyTitle("Inventa uma historinha sobre a lua, vai")).toBe(
      "Historinha sobre a lua",
    );
    expect(storyTitle("Conta outra")).toBe("História");
  });
});
