/**
 * Fixes that main had made in the old runtime.ts and that the merge carried
 * over to TextEngine: load queue, memory error and retry after OOM.
 */
import { beforeEach, describe, expect, it, mock } from "bun:test";

const GB = 1024 ** 3;
let totalRAM = 16 * GB;
let loads: { model: string; n_ctx: number; n_batch: number; flash_attn: boolean }[] = [];
let activeLoads = 0;
let maxActiveLoads = 0;
let completions: (() => Promise<unknown>)[] = [];
let streamedBeforeFailure = "";
let liveContexts = 0;
let enableErrors: Error[] = [];

mock.module("react-native", () => ({ Platform: { OS: "ios" } }));
mock.module("react-native-device-info", () => ({
  default: {
    getTotalMemory: async () => totalRAM,
    getUsedMemory: async () => 0,
    supportedAbis: async () => ["arm64"],
    getDeviceId: () => "iPhone15,2",
  },
}));
mock.module("@/shared/ai/log", () => ({
  aiDebug: () => {},
  aiInfo: () => {},
  aiWarn: () => {},
  aiError: () => {},
}));
mock.module("llama.rn", () => ({
  initLlama: async (params: (typeof loads)[number]) => {
    maxActiveLoads = Math.max(maxActiveLoads, ++activeLoads);
    await new Promise((resolve) => setTimeout(resolve, 5));
    activeLoads--;
    liveContexts++;
    loads.push(params);
    return {
      model: {},
      completion: async () => ({}),
      release: async () => {
        liveContexts--;
      },
      parallel: {
        enable: async (config: { n_batch?: number }) => {
          slotBatches.push(config.n_batch);
          const error = enableErrors.shift();
          if (error) throw error;
        },
        disable: async () => {},
        completion: async (
          _params: unknown,
          onToken: (slot: number, data: { token: string }) => void,
        ) => {
          if (streamedBeforeFailure) {
            onToken(0, { token: streamedBeforeFailure });
          }
          const next = completions.shift();
          return { promise: next ? next() : Promise.resolve({}), stop() {} };
        },
      },
    };
  },
}));

let slotBatches: (number | undefined)[] = [];

const { TextEngine } = await import("@/shared/ai/text-generation/engine");
const outOfMemory = () => Promise.reject(new Error("failed to allocate"));
const messages = [{ role: "user" as const, content: "Oi" }];

describe("TextEngine", () => {
  beforeEach(() => {
    totalRAM = 16 * GB;
    loads = [];
    slotBatches = [];
    maxActiveLoads = 0;
    completions = [];
    streamedBeforeFailure = "";
    liveContexts = 0;
    enableErrors = [];
  });

  it("loads one model at a time and ends with the last one requested", async () => {
    const engine = new TextEngine();
    const [a, b] = await Promise.all([
      engine.loadModel("a", "/a.gguf", GB),
      engine.loadModel("b", "/b.gguf", GB),
    ]);

    expect(a.ok && a.data.id).toBe("a" as never);
    expect(b.ok && b.data.id).toBe("b" as never);
    expect(maxActiveLoads).toBe(1);
    expect(engine.getState().modelId).toBe("b" as never);
  });

  it("does not load the same model twice", async () => {
    const engine = new TextEngine();
    await Promise.all([
      engine.loadModel("a", "/a.gguf", GB),
      engine.loadModel("a", "/a.gguf", GB),
    ]);
    expect(loads).toHaveLength(1);
  });

  it("never sends more text at once than the context accepts", async () => {
    totalRAM = 8 * GB;
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    completions = [outOfMemory];
    await engine.generate(messages, {});

    expect(loads).toHaveLength(2);
    expect(slotBatches).toEqual(loads.map((l) => l.n_batch));
  });

  it("ends unloaded when the unload is requested during a load", async () => {
    const engine = new TextEngine();
    const load = engine.loadModel("a", "/a.gguf", GB);
    await new Promise((resolve) => setTimeout(resolve, 2));
    await Promise.all([load, engine.unloadModel()]);

    expect(engine.isReady()).toBe(false);
    expect(liveContexts).toBe(0);
  });

  it("ends unloaded when the unload is requested during the reload after OOM", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    completions = [outOfMemory];

    const answer = engine.generate(messages, {});
    await new Promise((resolve) => setTimeout(resolve, 2));
    await Promise.all([answer, engine.unloadModel()]);

    expect(loads).toHaveLength(2);
    expect(engine.isReady()).toBe(false);
    expect(liveContexts).toBe(0);
  });

  it("frees the first attempt before retrying a load that ran out of memory", async () => {
    enableErrors = [new Error("failed to allocate")];
    const engine = new TextEngine();
    const result = await engine.loadModel("a", "/a.gguf", GB);

    expect(result.ok).toBe(true);
    expect(loads.map((l) => l.n_ctx)).toEqual([4096, 2048]);
    expect(liveContexts).toBe(1);
  });

  it("reports how much memory is missing", async () => {
    totalRAM = 2 * GB;
    const result = await new TextEngine().loadModel("a", "/a.gguf", 4 * GB);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("INSUFFICIENT_MEMORY");
    expect(result.error.message).toContain("Modelo precisa de ~6.0GB");
    expect(loads).toHaveLength(0);
  });

  it("uses flash attention only for models above 500 MB", async () => {
    const engine = new TextEngine();
    await engine.loadModel("small", "/small.gguf", 400_000_000);
    await engine.loadModel("large", "/large.gguf", 600_000_000);
    expect(loads.map((l) => l.flash_attn)).toEqual([false, true]);
  });

  it("reloads with a smaller context and retries once after OOM", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    completions = [outOfMemory];

    const result = await engine.generate(messages, {});

    expect(result.ok).toBe(true);
    expect(loads.map((l) => l.n_ctx)).toEqual([4096, 2048]);
  });

  it("does not retry forever, nor after part of the answer was shown", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    completions = [outOfMemory, outOfMemory];
    expect((await engine.generate(messages, {})).ok).toBe(false);
    expect(completions).toHaveLength(0);

    streamedBeforeFailure = "Olá";
    completions = [outOfMemory, async () => ({})];
    const result = await engine.generate(messages, {});
    expect(!result.ok && result.error.code).toBe("OOM");
    expect(completions).toHaveLength(1);
  });
});
