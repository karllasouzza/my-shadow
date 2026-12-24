import {
  ensureModelsDirectory,
  getModelPath,
  modelExists,
} from "@/shared/ai/models/paths";
import { MODELS_DIR, native } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";

describe("model-paths", () => {
  beforeEach(native.reset);

  it("monta o caminho com a extensão do tipo do modelo", () => {
    expect(getModelPath("m", "gguf")).toBe(`${MODELS_DIR}m.gguf`);
    expect(getModelPath("m", "bin")).toBe(`${MODELS_DIR}m.bin`);
  });

  it("cria a pasta de modelos quando ela falta", async () => {
    await ensureModelsDirectory();
    expect(native.files.has(MODELS_DIR)).toBe(true);
  });

  it("diz se o modelo está no disco", async () => {
    expect(await modelExists("m")).toBe(false);
    native.files.add(`${MODELS_DIR}m.gguf`);
    expect(await modelExists("m")).toBe(true);
  });
});
