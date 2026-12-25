import {
  createOpeners,
  openerKind,
  OPENERS_IN_ORDER,
} from "@/features/voice/model/openers";
import { describe, expect, it } from "bun:test";

describe("openers", () => {
  it("escolhe pela espera", () => {
    expect(openerKind("Você gosta de chuva?", 100)).toBe("quick");
    expect(openerKind("Você gosta de chuva?", 5_000)).toBe("slow");
    expect(openerKind("Oitenta páginas eu li hoje.", 0)).toBe("quick");
    for (const text of ["Oi, tudo bem?", "Boa noite.", "Obrigada!", " "]) {
      expect(openerKind(text, 5_000)).toBeNull();
    }
  });

  it("não repete a última e só usa as que estão prontas", () => {
    const ready = new Set(["Estou pensando…"]);
    const next = createOpeners(
      (opener) => ready.has(opener),
      () => 0,
    );
    expect(next("search")).toBeNull();
    expect(next("quick")).toBe("Estou pensando…");
    expect(next("quick")).toBeNull();
    ready.add("Um segundo…");
    expect(next("quick")).toBe("Um segundo…");
    expect(next("quick")).toBe("Estou pensando…");
  });

  it("grava primeiro uma de cada tipo", () => {
    expect(new Set(OPENERS_IN_ORDER).size).toBe(9);
    expect(OPENERS_IN_ORDER.slice(0, 4)).toEqual([
      "Estou pensando…",
      "Estou pensando, um segundo…",
      "Estou procurando, um segundo…",
      "Estou trabalhando nisso…",
    ]);
  });
});
