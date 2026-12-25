import {
  createOpeners,
  isWorthThinking,
  OPENERS_IN_ORDER,
} from "@/features/voice/model/openers";
import { describe, expect, it } from "bun:test";

describe("openers", () => {
  it("não diz que está pensando para um cumprimento", () => {
    expect(isWorthThinking("Você gosta de chuva?")).toBe(true);
    expect(isWorthThinking("Oitenta páginas eu li hoje.")).toBe(true);
    for (const text of ["Oi, tudo bem?", "Boa noite.", " Obrigada!"]) {
      expect(isWorthThinking(text)).toBe(false);
    }
  });

  it("não repete a última e só usa as que estão prontas", () => {
    const ready = new Set(["Estou pensando, um segundo…"]);
    const next = createOpeners(
      (opener) => ready.has(opener),
      () => 0,
    );
    expect(next("search")).toBeNull();
    expect(next("think")).toBe("Estou pensando, um segundo…");
    expect(next("think")).toBeNull();
    ready.add("Só um instante, estou pensando…");
    expect(next("think")).toBe("Só um instante, estou pensando…");
    expect(next("think")).toBe("Estou pensando, um segundo…");
  });

  it("grava primeiro uma de cada tipo", () => {
    expect(OPENERS_IN_ORDER.slice(0, 3)).toEqual([
      "Estou pensando, um segundo…",
      "Estou procurando, um segundo…",
      "Estou trabalhando nisso…",
    ]);
    expect(new Set(OPENERS_IN_ORDER).size).toBe(6);
  });
});
