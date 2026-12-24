/**
 * Fixes that main had made in the old runtime.ts and that the merge carried
 * over to TextEngine: load queue, memory error and retry after OOM.
 */
import { beforeEach, describe, expect, it, mock } from "bun:test";

const GB = 1024 ** 3;
let totalRAM = 16 * GB;
let loads: {
  model: string;
  n_ctx: number;
  n_batch: number;
  flash_attn: boolean;
}[] = [];
let activeLoads = 0;
let maxActiveLoads = 0;
let completions: (() => Promise<unknown>)[] = [];
let streamedBeforeFailure = "";
let stops = 0;
/** Order of what happens to the context. */
let calls: string[] = [];
let savedWith: object[] = [];
let files: Record<string, { tokenCount: number; cut: number }> = {};
let cacheTokens = 0;
let liveContexts = 0;
let prompts: string[][] = [];

mock.module("react-native", () => ({ Platform: { OS: "ios" } }));
mock.module("react-native-device-info", () => ({
  default: {
    getTotalMemory: async () => totalRAM,
    getUsedMemory: async () => 0,
    supportedAbis: async () => ["arm64"],
    getDeviceId: () => "iPhone15,2",
  },
}));
mock.module("@/modules/ai-native", () => ({
  getAvailableMemory: () => null,
  getCpuMaxFrequencies: () => [],
}));
mock.module("@/shared/ai/context-cache", () => ({
  save: async (_: unknown, id: string, model: object, cut: number) => {
    calls.push(`save ${id}`);
    savedWith.push({ model, cut });
    return true;
  },
  restore: async (_: unknown, id: string) => {
    calls.push(`restore ${id}`);
    return files[id] ?? null;
  },
}));
mock.module("@/shared/ai/log", () => ({
  aiDebug: () => {},
  aiInfo: () => {},
  aiWarn: () => {},
  aiError: () => {},
}));
mock.module("llama.rn", () => ({
  getBackendDevicesInfo: async () => [],
  loadLlamaModelInfo: async () => ({
    "general.architecture": "qwen3",
    "qwen3.block_count": "28",
    "qwen3.embedding_length": "1024",
    "qwen3.attention.head_count": "16",
    "qwen3.attention.head_count_kv": "8",
  }),
  initLlama: async (params: (typeof loads)[number]) => {
    maxActiveLoads = Math.max(maxActiveLoads, ++activeLoads);
    await new Promise((resolve) => setTimeout(resolve, 5));
    activeLoads--;
    liveContexts++;
    loads.push(params);
    return {
      model: { chatTemplates: { jinja: { defaultCaps: { tools: true } } } },
      getFormattedChat: async (chat: { content: string }[]) => ({
        prompt: chat.map((m) => m.content).join(""),
      }),
      tokenize: async (text: string) => ({ tokens: [...text] }),
      clearCache: async () => {},
      release: async () => {
        liveContexts--;
        calls.push("release");
      },
      stopCompletion: async () => void stops++,
      completion: async (
        params: { n_predict: number; messages: { content: string }[] },
        onToken: (data: { token: string }) => void,
      ) => {
        if (params.n_predict <= 1) return {}; // warmup
        calls.push("completion");
        prompts.push(params.messages.map((m) => m.content));
        if (streamedBeforeFailure) onToken({ token: streamedBeforeFailure });
        return completions.shift()?.() ?? { tokens_cached: cacheTokens };
      },
      get parallel() {
        throw new Error("o modo paralelo não deve ser usado");
      },
    };
  },
}));

const { TextEngine } = await import("@/shared/ai/text-generation/engine");
const outOfMemory = () => Promise.reject(new Error("failed to allocate"));
const engineStarted = async () => {
  while (prompts.length === 0) await Bun.sleep(1);
};
const messages = [{ role: "user" as const, content: "Oi" }];

describe("TextEngine", () => {
  beforeEach(() => {
    totalRAM = 16 * GB;
    loads = [];
    maxActiveLoads = 0;
    completions = [];
    streamedBeforeFailure = "";
    stops = 0;
    calls = [];
    savedWith = [];
    files = {};
    cacheTokens = 0;
    liveContexts = 0;
    prompts = [];
  });

  it("loads one model at a time and ends with the last one requested", async () => {
    const engine = new TextEngine();
    const [a, b] = await Promise.all([
      engine.loadModel("a", "/a.gguf", GB),
      engine.loadModel("b", "/b.gguf", GB),
    ]);

    expect(a.success && a.data.id).toBe("a" as never);
    expect(b.success && b.data.id).toBe("b" as never);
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

  it("reports how much memory is missing", async () => {
    totalRAM = 2 * GB;
    const result = await new TextEngine().loadModel("a", "/a.gguf", 4 * GB);

    expect(result.success).toBe(false);
    if (result.success) return;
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

    expect(result.success).toBe(true);
    expect(loads.map((l) => l.n_ctx)).toEqual([4096, 2048]);
  });

  it("gera sem o modo paralelo", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    completions = [async () => ({ text: "Olá" })];

    expect((await engine.generate(messages, {})).success).toBe(true);
    expect(completions).toHaveLength(0);
    expect((await engine.unloadModel()).success).toBe(true);
  });

  it("recarrega com metade do contexto", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);

    for (const expected of [2048, 1024, 512, 512]) {
      completions = [outOfMemory];
      expect((await engine.generate(messages, {})).success).toBe(true);
      expect(loads.at(-1)?.n_ctx).toBe(expected);
    }
  });

  it("recusa pedido simultâneo com BUSY", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    let finish = () => {};
    completions = [
      () => new Promise((resolve) => (finish = () => resolve({}))),
    ];

    const first = engine.generate(messages, {});
    const second = await engine.generate(messages, {});
    expect(!second.success && second.error.code).toBe("BUSY");
    expect(engine.getState().isGenerating).toBe(true);
    await engineStarted();
    expect(stops).toBe(0);

    finish();
    expect((await first).success).toBe(true);
    expect(engine.getState().isGenerating).toBe(false);
    expect((await engine.generate(messages, {})).success).toBe(true);
  });

  it("espera um pedido cancelado terminar em vez de recusar", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    let finish = () => {};
    completions = [
      () => new Promise((resolve) => (finish = () => resolve({}))),
    ];
    const abort = new AbortController();

    const first = engine.generate(messages, { abortSignal: abort.signal });
    await engineStarted();
    abort.abort();
    const second = engine.generate(messages, {});
    expect(stops).toBe(1);
    finish();

    const cancelled = await first;
    expect(!cancelled.success && cancelled.error.code).toBe("ABORTED");
    expect((await second).success).toBe(true);
  });

  const tools = [{ name: "busca", description: "", inputSchema: {} as never }];
  const askForTool = async () => ({
    tool_calls: [{ id: "1", function: { name: "busca", arguments: "{}" } }],
  });

  it("cancelar durante uma ferramenta libera a próxima mensagem", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    completions = [askForTool];
    const abort = new AbortController();
    let started = () => {};
    const toolStarted = new Promise<void>((resolve) => (started = resolve));

    const first = engine.generate(messages, {
      abortSignal: abort.signal,
      tools,
      onToolCall: () => {
        started();
        return new Promise(() => {}); // never ends
      },
    });
    await toolStarted;
    abort.abort();

    expect((await engine.generate(messages, {})).success).toBe(true);
    const cancelled = await first;
    expect(!cancelled.success && cancelled.error.code).toBe("ABORTED");
  });

  it("não repete a ferramenta quando falta memória", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    completions = [askForTool, outOfMemory];
    let toolCalls = 0;
    const result = await engine.generate(messages, {
      tools,
      onToolCall: async () => {
        toolCalls++;
        return { success: true, data: "" };
      },
    });
    expect(!result.success && result.error.code).toBe("OUT_OF_MEMORY");
    expect(toolCalls).toBe(1);
  });

  it("descarregar no meio da resposta não a dá como completa", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    // Ignores the first stop, as the engine does before it starts
    completions = [
      async () => {
        while (stops < 2) await Bun.sleep(1);
        return { text: "half" };
      },
    ];
    const answer = engine.generate(messages, {});
    await engineStarted();
    expect((await engine.unloadModel()).success).toBe(true);

    const result = await answer;
    expect(!result.success && result.error.code).toBe("ABORTED");
  });

  it("corta por conversa e avisa quantas mensagens saíram", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB); // 4096 tokens
    const old = "a".repeat(2500);
    const reply = { role: "assistant" as const, content: "r" };
    const long = [
      { role: "user" as const, content: old },
      reply,
      { role: "user" as const, content: "b".repeat(1500) },
    ];
    const cuts: number[] = [];
    const ask = (conversationId: string, chat: typeof long | typeof messages) =>
      engine.generate(chat, {
        conversationId,
        onEvent: (e) => e.type === "context" && cuts.push(e.cutMessages),
      });

    await ask("1", long);
    // Fits again, but moving the cut back would throw the cache away
    await ask("1", [long[0], reply, { role: "user", content: "c" }]);
    await ask("2", [long[0], reply, { role: "user", content: "c" }]);

    expect(cuts).toEqual([2, 2, 0]);
    expect(prompts.map((p) => p.length)).toEqual([1, 1, 3]);
  });

  it("deixa metade do contexto para uma resposta longa", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB); // 4096 tokens
    const ask = (length: number) =>
      engine.generate([{ role: "user", content: "a".repeat(length) }], {
        isLongReply: true,
      });
    expect((await ask(2040)).success).toBe(true);
    expect((await ask(2060)).success).toBe(false);
    expect(prompts).toHaveLength(1);
  });

  it("recusa mensagem maior que o contexto sem chamar o motor", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    const result = await engine.generate(
      [{ role: "user", content: "a".repeat(3585) }],
      {},
    );
    expect(!result.success && result.error.code).toBe("MESSAGE_TOO_LONG");
    expect(prompts).toHaveLength(0);
  });

  it("responde sem o texto extra quando ele não cabe", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    const result = await engine.generate(
      [{ role: "user", content: `${"a".repeat(3585)}Oi` }],
      { history: messages },
    );
    expect(result.success).toBe(true);
    expect(prompts).toEqual([["Oi"]]);
  });

  it("não chama o motor quando o cancelamento vem antes", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    const first = engine.generate(messages, {});
    await engine.cancel();

    const result = await first;
    expect(!result.success && result.error.code).toBe("ABORTED");
    expect(prompts).toHaveLength(0);
  });

  const ask = (engine: InstanceType<typeof TextEngine>, id: string) =>
    engine.generate(messages, { conversationId: id });

  it("grava a conversa anterior antes da nova", async () => {
    const engine = new TextEngine();
    await engine.loadModel("m", "/m.gguf", GB);
    cacheTokens = 1000;
    files.b = { tokenCount: 500, cut: 0 };

    await ask(engine, "a");
    await ask(engine, "a");
    await ask(engine, "b");
    expect(calls).toEqual([
      ...["restore a", "completion", "completion"],
      ...["save a", "restore b", "completion"],
    ]);
    expect(savedWith).toEqual([
      {
        model: {
          modelId: "m",
          modelBytes: GB,
          cacheTypeK: "f16",
          cacheTypeV: "f16",
        },
        cut: 0,
      },
    ]);
  });

  it("mantém o ponto de corte que veio do arquivo", async () => {
    const engine = new TextEngine();
    await engine.loadModel("m", "/m.gguf", GB);
    files.a = { tokenCount: 500, cut: 2 };
    await engine.generate(
      [...messages, { role: "assistant", content: "Olá" }, ...messages],
      { conversationId: "a" },
    );
    expect(prompts).toEqual([["Oi"]]);
  });

  it("grava antes de descarregar", async () => {
    const engine = new TextEngine();
    await engine.loadModel("m", "/m.gguf", GB);
    cacheTokens = 1000;
    await ask(engine, "a");
    calls = [];
    await engine.unloadModel();
    expect(calls).toEqual(["save a", "release"]);
  });

  it("grava uma conversa cancelada", async () => {
    const engine = new TextEngine();
    await engine.loadModel("m", "/m.gguf", GB);
    cacheTokens = 1000;
    const abort = new AbortController();
    const request = engine.generate(messages, {
      conversationId: "a",
      abortSignal: abort.signal,
    });
    await engineStarted();
    abort.abort();
    await request;
    await engine.persistCache();
    expect(calls.at(-1)).toBe("save a");
  });

  it("regrava só com 256 tokens novos", async () => {
    const engine = new TextEngine();
    await engine.loadModel("m", "/m.gguf", GB);
    const savesAfter = async (tokens: number) => {
      cacheTokens = tokens;
      await ask(engine, "a");
      await engine.persistCache();
      return savedWith.length;
    };
    expect(await savesAfter(255)).toBe(0);
    expect(await savesAfter(256)).toBe(1);
    expect(await savesAfter(511)).toBe(1);
    expect(await savesAfter(512)).toBe(2);
  });

  it("não grava o cache de uma geração que falhou", async () => {
    const engine = new TextEngine();
    await engine.loadModel("m", "/m.gguf", GB);
    cacheTokens = 1000;
    await ask(engine, "a");
    completions = [() => Promise.reject(new Error("decode failed"))];
    expect((await ask(engine, "a")).success).toBe(false);
    await engine.unloadModel();
    expect(savedWith).toEqual([]);
  });

  it("não grava durante uma geração", async () => {
    const engine = new TextEngine();
    await engine.loadModel("m", "/m.gguf", GB);
    cacheTokens = 1000;
    await ask(engine, "a");
    const request = ask(engine, "a");
    await engine.persistCache();
    expect(savedWith).toEqual([]);
    await request;
  });

  it("does not retry forever, nor after part of the answer was shown", async () => {
    const engine = new TextEngine();
    await engine.loadModel("a", "/a.gguf", GB);
    completions = [outOfMemory, outOfMemory];
    expect((await engine.generate(messages, {})).success).toBe(false);
    expect(completions).toHaveLength(0);

    streamedBeforeFailure = "Olá";
    completions = [outOfMemory, async () => ({})];
    const result = await engine.generate(messages, {});
    expect(!result.success && result.error.code).toBe("OUT_OF_MEMORY");
    expect(completions).toHaveLength(1);
  });
});
