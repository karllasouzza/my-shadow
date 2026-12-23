import { describe, expect, it } from "bun:test";
import {
  degradeConfigForOOM,
  MIN_N_CTX,
} from "@/shared/ai/text-generation/oom-detection";
import type { RuntimeConfig } from "@/shared/ai/text-generation/types";

const config: RuntimeConfig = {
  model: "/m.gguf",
  n_ctx: 4096,
  n_batch: 512,
  n_threads: 4,
  n_gpu_layers: 0,
  use_mmap: true,
  use_mlock: false,
};

describe("degradeConfigForOOM", () => {
  it("reduz o contexto pela metade e preserva o resto", () => {
    expect(degradeConfigForOOM(config)).toEqual({ ...config, n_ctx: 2048 });
    expect(config.n_ctx).toBe(4096);
  });

  it("não passa do mínimo", () => {
    expect(degradeConfigForOOM({ ...config, n_ctx: 700 })?.n_ctx).toBe(
      MIN_N_CTX,
    );
    expect(degradeConfigForOOM({ ...config, n_ctx: MIN_N_CTX })).toBeNull();
  });
});
