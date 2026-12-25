import {
  createOpeners,
  openerKind,
  OPENERS_IN_ORDER,
} from "@/features/voice/model/openers";
import { describe, expect, it } from "bun:test";

describe("openers", () => {
  it("escolhe pelo que a pessoa disse", () => {
    expect(openerKind("Você gosta de chuva?")).toBe("question");
    expect(openerKind("E por que isso acontece")).toBe("question");
    expect(openerKind("Hoje foi um dia longo.")).toBe("statement");
    expect(openerKind("Oitenta páginas eu li hoje.")).toBe("statement");
    expect(openerKind("Quero viajar.")).toBe("statement");
    for (const text of ["Oi, tudo bem?", "Boa noite.", "Obrigada!", " "]) {
      expect(openerKind(text)).toBeNull();
    }
  });

  it("não repete a última e só usa as que estão prontas", () => {
    const ready = new Set(["Hum…"]);
    const next = createOpeners(
      (opener) => ready.has(opener),
      () => 0,
    );
    expect(next("question")).toBeNull();
    expect(next("statement")).toBe("Hum…");
    expect(next("statement")).toBeNull();
    ready.add("Uhum…");
    expect(next("statement")).toBe("Uhum…");
    expect(next("statement")).toBe("Hum…");
  });

  it("grava primeiro uma de cada tipo", () => {
    expect(new Set(OPENERS_IN_ORDER).size).toBe(7);
    expect(OPENERS_IN_ORDER.slice(0, 3)).toEqual([
      "Deixa eu ver…",
      "Hum…",
      "Vou procurar…",
    ]);
  });
});
