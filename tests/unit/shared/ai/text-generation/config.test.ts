import {
  buildConfig,
  validateRuntimeConfig,
} from "@/shared/ai/text-generation/config";
import { ConfigBuilder } from "@/shared/ai/text-generation/config-builder";
import { deviceProfile } from "@/tests/helpers/device-profile";
import { describe, expect, it } from "bun:test";

const PATH = "/data/models/model.gguf";

describe("buildConfig", () => {
  it.each([
    ["low", 1024, 128, 2, 0],
    ["mid", 2048, 256, 4, 99],
    ["high", 4096, 512, 8, 99],
  ] as const)(
    "tier %s usa a configuração recomendada",
    (tier, n_ctx, n_batch, n_threads, n_gpu_layers) => {
      const config = buildConfig(deviceProfile(tier), PATH);
      expect(config).toEqual({
        model: PATH,
        n_ctx,
        n_batch,
        n_threads,
        n_gpu_layers,
        use_mmap: true,
        use_mlock: false,
      });
      expect(validateRuntimeConfig(config)).toBe(true);
    },
  );

  it("dá prioridade aos overrides e preserva o resto", () => {
    const config = buildConfig(deviceProfile("low"), PATH, { n_ctx: 512 });
    expect(config).toMatchObject({ n_ctx: 512, n_batch: 128, model: PATH });
  });
});

describe("ConfigBuilder", () => {
  it("exige o caminho do modelo", () => {
    expect(() =>
      ConfigBuilder.fromDeviceProfile(deviceProfile("low")).build(),
    ).toThrow("Model path is required");
  });

  it("recusa contexto inválido", () => {
    expect(() =>
      ConfigBuilder.fromDeviceProfile(deviceProfile("low"))
        .withModel(PATH)
        .withContextSize(0)
        .build(),
    ).toThrow("Invalid context size");
  });
});

describe("validateRuntimeConfig", () => {
  const valid = buildConfig(deviceProfile("low"), PATH);

  it.each(["f16", "q8_0", "q4_0"])("aceita cache %s", (type) => {
    expect(
      validateRuntimeConfig({ ...valid, cache_type_k: type, cache_type_v: type }),
    ).toBe(true);
  });

  it.each([
    { model: undefined },
    { n_ctx: 0 },
    { n_batch: 0 },
    { n_threads: 0 },
    { use_mmap: "sim" },
    { cache_type_k: "q2" },
    { cache_type_v: "" },
  ])("recusa %j", (invalid) => {
    expect(validateRuntimeConfig({ ...valid, ...invalid })).toBe(false);
  });

  it("recusa o que não é objeto", () => {
    expect(validateRuntimeConfig(null)).toBe(false);
    expect(validateRuntimeConfig("config")).toBe(false);
  });
});
