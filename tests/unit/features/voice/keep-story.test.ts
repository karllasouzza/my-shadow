import { beforeEach, describe, expect, it, mock } from "bun:test";

interface Saved {
  id: string;
  title: string;
  text: string;
  conversationId: string;
}
let documents: Saved[] = [];
let isFull = false;
mock.module("@/shared/documents", () => ({
  listDocumentsFrom: (id: string) =>
    documents.filter((d) => d.conversationId === id),
  createDocument(input: Omit<Saved, "id">) {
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

const { keepStory } = await import("@/features/voice/service/keep-story");
const { storyTitle } = await import("@/features/voice/model/story-request");

const REQUEST = "Me conta uma história de um gato.";

beforeEach(() => {
  documents = [];
  isFull = false;
});

describe("keep-story", () => {
  it("guarda a história e junta a continuação", () => {
    keepStory(REQUEST, "Era uma vez.", "a");
    expect(documents[0]).toMatchObject({
      title: "História de um gato",
      conversationId: "a",
    });

    const more = "Continua a história.";
    keepStory(more, "Ele voltou.", "a", "Era uma vez.");
    expect(documents.map(({ text }) => text)).toEqual([
      "Era uma vez.\n\nEle voltou.",
    ]);
  });

  it("começa outro documento para uma história nova ou quando não cabe", () => {
    keepStory(REQUEST, "Era uma vez.", "a");
    keepStory(REQUEST, "Outro gato.", "a", "Era uma vez.");
    expect(documents).toHaveLength(2);
    isFull = true;
    keepStory("Continua a história.", "Fim.", "a", "Outro gato.");
    expect(documents).toHaveLength(3);
  });

  it("dá nome à história pelo pedido", () => {
    expect(storyTitle("Inventa uma historinha sobre a lua, vai")).toBe(
      "Historinha sobre a lua",
    );
    expect(storyTitle("Conta outra")).toBe("História");
  });
});
