import { expect, mock, test } from "bun:test";

mock.module("@/shared/documents", () => ({ MAX_TITLE_LENGTH: 60 }));
const { titleFrom } =
  await import("@/features/documents/utils/document-labels");

test("o título sai da primeira linha, sem marcas e sem cortar palavras", () => {
  expect(titleFrom("\n## **O gato** e a lua\nEra uma vez")).toBe(
    "O gato e a lua",
  );
  const long = titleFrom("palavra ".repeat(20));
  expect(long.length).toBeLessThanOrEqual(60);
  expect(long).toEndWith("palavra…");
  expect(titleFrom("  \n")).toBe("Sem título");
});
