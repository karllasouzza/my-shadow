import { findModelById, getAllModels } from "@/shared/ai/models/catalog";
import { describe, expect, it } from "bun:test";

describe("catálogo de modelos", () => {
  it("não repete ids", () => {
    const ids = getAllModels().map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("aponta todo download para um .gguf em https", () => {
    for (const model of getAllModels()) {
      expect(model.downloadLink).toMatch(/^https:\/\/.+\.gguf$/);
    }
  });

  it("estima mais RAM do que o tamanho do arquivo", () => {
    for (const model of getAllModels()) {
      expect(model.fileSizeBytes).toBeGreaterThan(0);
      expect(model.estimatedRamBytes).toBeGreaterThan(model.fileSizeBytes);
    }
  });

  it("encontra por id", () => {
    expect(findModelById("sabia-7b")?.displayName).toBe("Sabiá 7B");
    expect(findModelById("inexistente")).toBeUndefined();
  });
});
