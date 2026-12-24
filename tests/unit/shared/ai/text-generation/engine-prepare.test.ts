/** What the engine does between messages. Uses real time: 1 second of idle. */
import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { Message } from "@/shared/ai/text-generation/types";

interface Request {
  messages: Message[];
  n_predict: number;
  tools?: unknown[];
  add_generation_prompt?: boolean;
}

const GB = 1024 ** 3;
let requests: Request[] = [];
const isPreparation = (request: Request) =>
  request.add_generation_prompt === false;
let stops = 0;
/** Ends the preparation in progress; stopCompletion does it too. */
let endPreparation: (() => void) | null = null;

mock.module("@/shared/device", () => ({
  readDevice: async () => ({
    usableMemory: 16 * GB,
    availableMemory: 8 * GB,
    cpuFrequencies: [],
    hasGPU: false,
    isIOS: false,
  }),
}));
mock.module("@/shared/random-id", () => ({ generateUUID: () => "0" }));
mock.module("@/shared/ai/context-cache", () => ({
  save: async () => true,
  restore: async () => null,
}));
mock.module("@/shared/ai/log", () => ({
  aiDebug() {},
  aiInfo() {},
  aiWarn() {},
  aiError() {},
}));
mock.module("llama.rn", () => ({
  loadLlamaModelInfo: async () => ({}),
  initLlama: async () => ({
    model: { chatTemplates: { jinja: { defaultCaps: { tools: true } } } },
    getFormattedChat: async () => ({ prompt: "Oi" }),
    tokenize: async () => ({ tokens: [1] }),
    clearCache: async () => {},
    release: async () => {},
    stopCompletion: async () => {
      stops++;
      endPreparation?.();
    },
    completion: async (
      params: Request,
      onToken?: (data: { token: string }) => void,
    ) => {
      if (params.messages[0].content === ".") return {}; // warmup
      requests.push(params);
      if (isPreparation(params)) {
        await new Promise<void>((resolve) => (endPreparation = resolve));
        endPreparation = null;
      }
      onToken?.({ token: "Olá" });
      return { tokens_cached: 10 };
    },
  }),
}));

const { TextEngine } = await import("@/shared/ai/text-generation/engine");
const question = { role: "user" as const, content: "Oi" };
const tools = [
  {
    name: "web_search",
    description: "Pesquisa",
    inputSchema: { type: "object" as const, properties: {} },
  },
];
const preparations = () => requests.filter(isPreparation);

async function loadEngine() {
  const engine = new TextEngine();
  await engine.loadModel("m", "/m.gguf", GB);
  return engine;
}

describe("TextEngine", () => {
  beforeEach(() => {
    requests = [];
    stops = 0;
    endPreparation = null;
  });

  it("prepara o cache após 1 segundo", async () => {
    const engine = await loadEngine();
    await engine.generate([question], { conversationId: "a" });
    await Bun.sleep(900);
    expect(preparations()).toHaveLength(0);

    await Bun.sleep(200);
    expect(preparations()).toHaveLength(1);
    expect(preparations()[0]).toMatchObject({
      n_predict: 1,
      messages: [
        question,
        { role: "assistant", content: "Olá" },
        // Makes the template treat the answer as history
        { role: "user", content: "" },
      ],
    });
    await engine.unloadModel();
  });

  it("prepara a conversa sem o texto extra do pedido", async () => {
    const engine = await loadEngine();
    await engine.generate([{ role: "user", content: "lembrança + Oi" }], {
      conversationId: "a",
      history: [question],
    });
    await Bun.sleep(1100);
    expect(preparations()[0].messages[0]).toEqual(question);
    await engine.unloadModel();
  });

  it("não prepara quando outra mensagem chega antes", async () => {
    const engine = await loadEngine();
    await engine.generate([question], { conversationId: "a" });
    await Bun.sleep(800);
    await engine.generate([question], { conversationId: "a" });
    await Bun.sleep(800);
    expect(preparations()).toHaveLength(0);
    await engine.unloadModel();
  });

  it("interrompe a preparação quando chega uma mensagem", async () => {
    const engine = await loadEngine();
    await engine.generate([question], { conversationId: "a" });
    await Bun.sleep(1100);
    expect(endPreparation).not.toBeNull();

    const start = performance.now();
    const result = await engine.generate([question], { conversationId: "a" });
    expect(result.success).toBe(true);
    expect(stops).toBeGreaterThan(0);
    expect(performance.now() - start).toBeLessThan(100);
    await engine.unloadModel();
  });

  it("não prepara depois de descarregar o modelo", async () => {
    const engine = await loadEngine();
    await engine.generate([question], { conversationId: "a" });
    await engine.unloadModel();
    await Bun.sleep(1100);
    expect(preparations()).toHaveLength(0);
  });

  it("prepara as ferramentas após a carga", async () => {
    const engine = await loadEngine();
    const preparing = engine.prepareTools(tools);
    while (!endPreparation) await Bun.sleep(1);
    expect(preparations()[0].tools).toEqual([
      {
        type: "function",
        function: {
          name: "web_search",
          description: "Pesquisa",
          parameters: tools[0].inputSchema,
        },
      },
    ]);
    endPreparation();
    await preparing;

    // The definitions are already there, or a conversation took their place
    await engine.prepareTools(tools);
    expect(preparations()).toHaveLength(1);
    await engine.unloadModel();
  });
});
