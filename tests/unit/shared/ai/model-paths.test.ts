import {
  ensureModelsDirectory,
  getModelPath,
  modelExists,
} from "@/shared/ai/model-paths";
import { MODELS_DIR, native } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";

describe("model-paths", () => {
  beforeEach(native.reset);

  it("monta o caminho .gguf dentro da pasta de modelos", () => {
    expect(getModelPath("m")).toBe(`${MODELS_DIR}m.gguf`);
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
