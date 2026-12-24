import {
  buildContextConfig,
  calculateRamTier,
  InsufficientMemoryError,
  validateContextConfig,
} from "@/shared/ai/text-generation/config";
import { GB, native } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";

function setMemory(totalGB: number, usedGB: number) {
  native.device.totalMemory = totalGB * GB;
  native.device.usedMemory = usedGB * GB;
}

describe("buildContextConfig", () => {
  beforeEach(native.reset);

  it.each([
    [4, 1024, 128, "q4_0"],
    [7, 2048, 256, "q8_0"],
    [16, 4096, 512, "q8_0"],
  ] as const)(
    "aparelho com %d GB livres usa n_ctx %d",
    async (totalGB, n_ctx, n_batch, cache) => {
      setMemory(totalGB, 0);
      const config = await buildContextConfig({ fileSizeBytes: 0.3 * GB });
      expect(config).toMatchObject({
        n_ctx,
        n_batch,
        cache_type_k: cache,
        cache_type_v: cache,
        n_gpu_layers: 0,
        use_mmap: true,
        use_mlock: false,
      });
      expect(validateContextConfig(config)).toBe(true);
    },
  );

  it("respeita o n_ctx pedido", async () => {
    const config = await buildContextConfig({
      fileSizeBytes: GB,
      overrideNCtx: 512,
    });
    expect(config.n_ctx).toBe(512);
  });

  it("recusa modelo que não cabe na memória livre", async () => {
    setMemory(8, 7);
    await expect(
      buildContextConfig({ fileSizeBytes: 4 * GB }),
    ).rejects.toBeInstanceOf(InsufficientMemoryError);
  });
});

describe("calculateRamTier", () => {
  it.each([
    [3.9, "low"],
    [4, "mid"],
    [6.9, "mid"],
    [7, "high"],
  ] as const)("%d GB livres é %s", (gb, tier) => {
    expect(calculateRamTier(gb)).toBe(tier);
  });
});

describe("validateContextConfig", () => {
  const valid = { n_ctx: 1024, n_batch: 128, n_ubatch: 64, n_threads: 4, n_gpu_layers: 0 };

  it("aceita uma configuração completa", () => {
    expect(validateContextConfig(valid)).toBe(true);
  });

  it.each([
    { n_ctx: 0 },
    { n_batch: undefined },
    { n_ubatch: NaN },
    { n_threads: 0 },
    { n_gpu_layers: -1 },
  ])("recusa %p", (invalid) => {
    expect(validateContextConfig({ ...valid, ...invalid })).toBe(false);
  });
});
