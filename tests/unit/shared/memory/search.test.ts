import { describe, expect, it } from "bun:test";
import { searchMemories } from "../../../../shared/memory/search";
import { DEV_CASES, MEMORIES, TEST_CASES, UNRELATED } from "./fixture";

const memory = (id: string, text: string, saidAt = "2026-01-01") => ({
  id,
  text,
  saidAt,
});
const texts = (found: { text: string }[]) => found.map(({ text }) => text);

describe("searchMemories", () => {
  it("ignores case, accents and plural (MEM-07)", () => {
    const found = searchMemories(
      [memory("1", "Minha REUNIÃO é às nove"), memory("2", "Gosto de café")],
      "tenho reunioes demais",
    );
    expect(texts(found)).toEqual(["Minha REUNIÃO é às nove"]);
  });

  it("finds nothing when only common words match (MEM-07, MEM-09)", () => {
    const memories = [memory("1", "Eu quero muito fazer uma viagem")];
    expect(searchMemories(memories, "o que eu quero fazer?")).toEqual([]);
    expect(searchMemories(memories, "")).toEqual([]);
  });

  it("puts the most recent first on a tie (MEM-10)", () => {
    const found = searchMemories(
      [
        memory("old", "Moro em Recife", "2025-01-01"),
        memory("new", "Moro em Natal", "2026-05-01"),
      ],
      "onde eu moro?",
    );
    expect(found.map(({ id }) => id)).toEqual(["new", "old"]);
  });

  it("uses the previous message, with less weight (MEM-06)", () => {
    const memories = [
      memory("1", "Tenho prova de inglês em março"),
      memory("2", "Meu violão está sem cordas"),
    ];
    const found = searchMemories(memories, "e o violão?", "falei da prova");
    expect(found.map(({ id }) => id)).toEqual(["2", "1"]);
  });

  it("follows a corrected text", () => {
    expect(searchMemories([memory("c", "Moro em Recife")], "Recife")).toHaveLength(1);
    expect(searchMemories([memory("c", "Moro em Natal")], "Recife")).toEqual([]);
  });

  it("handles words named like object properties", () => {
    expect(searchMemories([memory("p", "oi")], "constructor toString")).toEqual([]);
  });
});

describe("search quality on fictitious memories", () => {
  const memories = MEMORIES.map((text, i) => memory(`q${i}`, text));
  const hits = (cases: [string, string][]) =>
    cases.filter(([question, expected]) =>
      searchMemories(memories, question)
        .slice(0, 3)
        .some(({ text }) => text.includes(expected)),
    ).length / cases.length;

  it("brings the right memory among the first 3 in at least 70%", () => {
    expect(memories).toHaveLength(100);
    expect(hits(DEV_CASES)).toBeGreaterThanOrEqual(0.7);
    expect(hits(TEST_CASES)).toBeGreaterThanOrEqual(0.7);
  });

  it("brings something for at most 4 of 20 unrelated questions", () => {
    const wrong = UNRELATED.filter(
      (question) => searchMemories(memories, question).length > 0,
    );
    expect(UNRELATED).toHaveLength(20);
    expect(wrong.length).toBeLessThanOrEqual(4);
  });
});
