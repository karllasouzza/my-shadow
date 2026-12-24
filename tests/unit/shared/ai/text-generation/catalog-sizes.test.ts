import { describe, expect, it } from "bun:test";
import {
  findModelById,
  MODEL_CATALOG,
} from "@/shared/ai/text-generation/catalog";

describe("MODEL_CATALOG", () => {
  it("informa o tamanho real do Periquito 3B (2,69 GB, não MB)", () => {
    expect(findModelById("periquito-3b")?.fileSizeBytes).toBe(2_692_635_232);
  });

  // Um GGUF em Q3/Q4 ocupa de 0,4 a 1,1 byte por parâmetro. Trocar MB por GB
  // sai dessa faixa por mil vezes.
  it.each(MODEL_CATALOG.map((m) => [m.id, m] as const))(
    "%s tem tamanho em bytes compatível com o número de parâmetros",
    (_id, model) => {
      const params = parseFloat(model.bytes ?? "") * 1e9;

      expect(Number.isInteger(model.fileSizeBytes)).toBe(true);
      expect(model.fileSizeBytes / params).toBeGreaterThan(0.4);
      expect(model.fileSizeBytes / params).toBeLessThan(1.1);
      expect(model.estimatedRamBytes).toBeGreaterThan(model.fileSizeBytes);
    },
  );
});
