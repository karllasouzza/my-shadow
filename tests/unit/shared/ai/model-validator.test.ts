import { validateModel } from "@/shared/ai/model-validator";
import { deviceProfile } from "@/tests/helpers/device-profile";
import { GB, MODELS_DIR, native } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";

const PATH = `${MODELS_DIR}m.gguf`;

async function validate(size: number, profile = deviceProfile("mid")) {
  const result = await validateModel("m", PATH, size, profile);
  if (!result.success) throw new Error(result.error.message);
  return result.data;
}

describe("validateModel", () => {
  beforeEach(() => {
    native.reset();
    native.files.add(PATH);
  });

  it("aprova um modelo que cabe na memória", async () => {
    expect(await validate(GB)).toEqual({ valid: true, errors: [], warnings: [] });
  });

  it("recusa arquivo ausente", async () => {
    native.files.clear();
    expect((await validate(GB)).errors).toEqual([
      "Arquivo do modelo não encontrado",
    ]);
  });

  it("recusa tamanho inválido", async () => {
    expect((await validate(0)).valid).toBe(false);
  });

  it("recusa modelo que não cabe na memória disponível", async () => {
    const result = await validate(GB, deviceProfile("mid", { availableRAM: 1 }));
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain("Disponível: 1.0GB");
  });

  it("só avisa quando o modelo passa do recomendado", async () => {
    const result = await validate(1.5 * GB, deviceProfile("low"));
    expect(result.valid).toBe(true);
    expect(result.warnings).toHaveLength(2);
  });
});
