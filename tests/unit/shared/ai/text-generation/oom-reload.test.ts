import type { ChatMessage } from "@/database/chat/types";
import { findModelById } from "@/shared/ai/text-generation/catalog";
import { AIRuntime } from "@/shared/ai/text-generation/runtime";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import * as llamaRn from "llama.rn";
import { GB, native } from "../../../../helpers/native";

const SMALL = 500_000_000;
const messages: ChatMessage[] = [
  { id: "1", role: "user", content: "Oi", createdAt: "2026-01-01T00:00:00Z" },
];

type Reply = string | Error;

// Simulação do llama.rn: registra a ordem das chamadas nativas e quantos
// contextos existem ao mesmo tempo.
let calls: string[];
let live: number;
let maxLive: number;
let replies: Reply[];
let initErrors: (Error | null)[];

async function fakeInitLlama({ model, n_ctx }: llamaRn.ContextParams) {
  calls.push(`init ${model} ${n_ctx}`);
  await Promise.resolve();
  const initError = initErrors.shift();
  if (initError) throw initError;
  maxLive = Math.max(maxLive, ++live);

  return {
    parallel: {
      enable: async () => {},
      disable: async () => {},
      completion: async (
        params: { n_predict: number },
        onToken: (id: number, data: { token: string }) => void,
      ) => {
        const isWarmup = params.n_predict === 1;
        const reply = isWarmup ? "ok" : (replies.shift() ?? "ok");
        if (!isWarmup) calls.push(`completion ${n_ctx}`);

        const run = async () => {
          if (reply instanceof Error) throw reply;
          onToken(0, { token: reply });
          return { timings: {} };
        };
        return { promise: run(), stop: async () => {} };
      },
    },
    release: async () => {
      await Promise.resolve();
      live--;
      calls.push(`release ${model} ${n_ctx}`);
    },
  };
}

const oom = () => new Error("failed to allocate buffer");

beforeEach(() => {
  calls = [];
  live = 0;
  maxLive = 0;
  replies = [];
  initErrors = [];
  // Aparelho de 6 GB sem GPU: nível "mid", n_ctx 2048
  native.device.totalMemory = 6 * GB;
  native.device.usedMemory = 0.3 * GB;
  spyOn(llamaRn, "initLlama").mockImplementation(
    fakeInitLlama as unknown as typeof llamaRn.initLlama,
  );
});

afterEach(() => {
  mock.restore();
  native.reset();
});

async function waitForCall(call: string) {
  for (let i = 0; i < 100 && !calls.includes(call); i++)
    await Promise.resolve();
  expect(calls).toContain(call);
}

async function loaded() {
  const runtime = new AIRuntime();
  expect((await runtime.loadModel("a", "a.gguf", SMALL)).success).toBe(true);
  return runtime;
}

describe("falta de memória durante a geração", () => {
  it("libera o modelo, recarrega com metade do contexto e gera de novo", async () => {
    const runtime = await loaded();
    replies = [oom(), "resposta"];

    const result = await runtime.streamCompletion(messages);

    expect(result.success && result.data.text).toBe("resposta");
    expect(calls).toEqual([
      "init a.gguf 2048",
      "completion 2048",
      "release a.gguf 2048",
      "init a.gguf 1024",
      "completion 1024",
    ]);
    expect(maxLive).toBe(1);
    expect(runtime.isModelLoaded("a")).toBe(true);
  });

  it("tenta de novo só uma vez", async () => {
    const runtime = await loaded();
    replies = [oom(), oom(), "não chega aqui"];

    const result = await runtime.streamCompletion(messages);

    expect(!result.success && result.error.code).toBe("GENERATION_FAILED");
    expect(calls.filter((c) => c.startsWith("init"))).toHaveLength(2);
  });

  it("não recarrega em erros que não são de memória", async () => {
    const runtime = await loaded();
    replies = [new Error("prompt inválido")];

    const result = await runtime.streamCompletion(messages);

    expect(!result.success && result.error.code).toBe("GENERATION_FAILED");
    expect(calls).toEqual(["init a.gguf 2048", "completion 2048"]);
  });

  it("informa memória insuficiente se nem o recarregamento couber", async () => {
    const runtime = await loaded();
    replies = [oom()];
    initErrors = [new Error("Failed to load model")];

    const result = await runtime.streamCompletion(messages);

    expect(!result.success && result.error.code).toBe("INSUFFICIENT_MEMORY");
    expect(runtime.isModelLoaded()).toBe(false);
    expect(runtime.getCurrentModel()).toBeNull();
    expect(live).toBe(0);
  });

  it("não gera de novo se a pessoa cancelar durante o recarregamento", async () => {
    const runtime = await loaded();
    const abort = new AbortController();
    replies = [oom(), "não chega aqui"];

    const pending = runtime.streamCompletion(messages, {
      abortSignal: abort.signal,
    });
    await waitForCall("init a.gguf 1024");
    abort.abort();

    const result = await pending;
    expect(!result.success && result.error.code).toBe("ABORTED");
    expect(calls).not.toContain("completion 1024");
  });

  it("nunca mantém dois modelos se outro for carregado no meio", async () => {
    const runtime = await loaded();
    replies = [oom()];

    const pending = runtime.streamCompletion(messages);
    await waitForCall("init a.gguf 1024");
    await Promise.all([pending, runtime.loadModel("b", "b.gguf", SMALL)]);

    expect(maxLive).toBe(1);
    expect(live).toBe(1);
    expect(runtime.isModelLoaded("b")).toBe(true);
  });

  it("descarrega de verdade se o pedido vier durante o recarregamento", async () => {
    const runtime = await loaded();
    replies = [oom()];

    const pending = runtime.streamCompletion(messages);
    await waitForCall("init a.gguf 1024");
    await Promise.all([pending, runtime.unloadModel()]);

    expect(live).toBe(0);
    expect(runtime.isModelLoaded()).toBe(false);
  });

  it("recoverFromOOMDegradation recarrega com o contexto original", async () => {
    const runtime = await loaded();
    replies = [oom(), "ok"];
    await runtime.streamCompletion(messages);

    await runtime.recoverFromOOMDegradation();

    expect(calls.slice(-2)).toEqual([
      "release a.gguf 1024",
      "init a.gguf 2048",
    ]);
  });
});

describe("checagem de memória antes de carregar", () => {
  it("recusa o Periquito 3B em um aparelho de 6 GB", async () => {
    // Num aparelho de 6 GB o app conta com ~4,5 GB, e o limite é 75% disso
    const model = findModelById("periquito-3b")!;
    const result = await new AIRuntime().loadModel(
      model.id,
      "p.gguf",
      model.fileSizeBytes,
    );

    expect(!result.success && result.error.code).toBe("INSUFFICIENT_MEMORY");
    expect(calls).toEqual([]);
  });
});
