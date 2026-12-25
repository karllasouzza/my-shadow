import { expect, it, mock } from "bun:test";

mock.module("@/shared/ai/speech", () => ({
  hasReliablePeriods: () => true,
  transcribe: async () => "",
}));
const { completesSearch, isTurnFinished } =
  await import("@/features/voice/service/transcriber");

it("espera mais quando a pesquisa ainda não diz o quê", () => {
  expect(isTurnFinished("Pesquisa na internet.")).toBe(false);
  expect(isTurnFinished("Pesquisa na internet um filme.")).toBe(true);
  expect(isTurnFinished("Me conta uma história.")).toBe(true);
});

it("só completa a pesquisa com o que faltava", () => {
  const before = "Pesquisa na internet.";
  expect(completesSearch(before, "de pão de queijo.")).toBe(true);
  expect(completesSearch(before, "Pesquisa um filme.")).toBe(false);
  expect(completesSearch(before, "Deixa pra lá.")).toBe(false);
  expect(completesSearch(before, "Não.")).toBe(false);
  expect(completesSearch("Me conta uma história.", "de gato")).toBe(false);
});
