import type { Memory } from "@/shared/memory";
import { describe, expect, it, mock } from "bun:test";

mock.module("react-native-mmkv", () => ({
  createMMKV: () => ({ isEncrypted: true, getString: () => undefined }),
}));
mock.module("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItem: () =>
    JSON.stringify({ storageId: "memory-test", encryptionKey: "k".repeat(32) }),
}));
mock.module("expo-crypto", () => ({ getRandomBytes: () => new Uint8Array() }));
mock.module("react-native-get-random-values", () => ({}));

const { failureMessage, filterMemories, memorySummary, relativeDay } =
  await import("@/features/memory/utils/memory-labels");

const memory = (id: string, text: string, quote = text): Memory => ({
  id,
  text,
  quote,
  conversationId: "c",
  messageId: id,
  saidAt: "2026-12-24T12:00:00.000Z",
  pinned: false,
  usedIn: [],
});

const at = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(y, m - 1, d, h, min);

describe("relativeDay", () => {
  const now = at(2026, 12, 24, 0, 10);

  it("usa o dia do calendário, não 24 horas", () => {
    expect(relativeDay(at(2026, 12, 24, 0, 1).toISOString(), now)).toBe("hoje");
    expect(relativeDay(at(2026, 12, 23, 23, 59).toISOString(), now)).toBe(
      "ontem",
    );
    expect(relativeDay(at(2026, 12, 23, 0, 0).toISOString(), now)).toBe(
      "ontem",
    );
  });

  it("escreve a data, com o ano só quando é outro", () => {
    expect(relativeDay(at(2026, 12, 20, 9).toISOString(), now)).toBe(
      "em 20 de dezembro",
    );
    expect(relativeDay(at(2025, 3, 1, 9).toISOString(), now)).toBe(
      "em 1 de março de 2025",
    );
  });
});

describe("filterMemories", () => {
  const all = [
    memory("a", "Minha prova de inglês é em março", "e eu nem abri o livro"),
    memory("b", "Quero ler antes de dormir"),
  ];
  const ids = (query: string) => filterMemories(all, query).map((m) => m.id);

  it("ignora acentos, maiúsculas e a ordem das palavras", () => {
    expect(ids("MARCO ingles")).toEqual(["a"]);
  });

  it("procura também na frase original", () => {
    expect(ids("livro")).toEqual(["a"]);
  });

  it("mostra tudo quando a busca está vazia e nada quando não acha", () => {
    expect(ids("  ")).toEqual(["a", "b"]);
    expect(ids("prova dormir")).toEqual([]);
  });
});

describe("textos", () => {
  it("resume quantas lembranças existem e se estão em uso", () => {
    expect(memorySummary(0, "on")).toBe("Nenhuma guardada");
    expect(memorySummary(1, "on")).toBe("1 guardada");
    expect(memorySummary(5, "off")).toBe(
      "5 guardadas, sem usar nas conversas",
    );
    expect(memorySummary(0, "unavailable")).toBe("Não consegui abrir agora");
  });

  it("usa o texto combinado quando a memória está cheia", () => {
    expect(failureMessage("full")).toBe(
      "A memória está cheia. Apague algo para guardar mais.",
    );
  });
});
