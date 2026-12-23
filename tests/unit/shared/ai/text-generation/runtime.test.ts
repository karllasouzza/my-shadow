import type { ChatMessage } from "@/database/chat/types";
import { AIRuntime } from "@/shared/ai/text-generation/runtime";
import { GB, native, settle } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";

const PATH = "file:///documents/models/m-7b.gguf";
const messages: ChatMessage[] = [
  { id: "1", role: "user", content: "Oi", createdAt: "2026-01-01T00:00:00Z" },
];

/** Faz o modelo simulado emitir estes tokens. */
function emits(...tokens: string[]) {
  native.llama.generation = async (emit) => {
    for (const token of tokens) emit({ token });
  };
}

async function loadedRuntime(path = PATH, size = GB) {
  const runtime = new AIRuntime();
  expect((await runtime.loadModel("m", path, size)).success).toBe(true);
  return runtime;
}

beforeEach(() => {
  native.reset();
  Object.assign(native.device, { totalMemory: 16 * GB, usedMemory: 2 * GB });
});

describe("AIRuntime.loadModel", () => {
  it("carrega o modelo com mmap e sem mlock", async () => {
    const runtime = await loadedRuntime();
    expect(runtime.getCurrentModel()).toEqual({ id: "m", isLoaded: true });
    expect(native.llama.inits[0]).toMatchObject({
      model: PATH,
      use_mmap: true,
      use_mlock: false,
      flash_attn: false,
    });
  });

  it("não recarrega o modelo que já está carregado", async () => {
    const runtime = await loadedRuntime();
    await runtime.loadModel("m", PATH, GB);
    expect(native.llama.inits).toHaveLength(1);
  });

  it("libera o modelo anterior ao trocar", async () => {
    const runtime = await loadedRuntime();
    await runtime.loadModel("n", "file:///n.gguf", GB);
    expect(native.llama.releases).toBe(1);
    expect(runtime.isModelLoaded("m")).toBe(false);
    expect(runtime.isModelLoaded("n")).toBe(true);
  });

  it("atende pedidos simultâneos em ordem", async () => {
    const runtime = new AIRuntime();
    const results = await Promise.all([
      runtime.loadModel("a", "file:///a.gguf", GB),
      runtime.loadModel("b", "file:///b.gguf", GB),
    ]);
    expect(results.every((r) => r.success)).toBe(true);
    expect(native.llama.inits.map((p) => p.model)).toEqual([
      "file:///a.gguf",
      "file:///b.gguf",
    ]);
    expect(runtime.getCurrentModel()?.id).toBe("b");
  });

  it("recusa modelo que não cabe na memória", async () => {
    const result = await new AIRuntime().loadModel("m", PATH, 20 * GB);
    expect(result).toMatchObject({
      success: false,
      error: { code: "INSUFFICIENT_MEMORY" },
    });
    expect(native.llama.inits).toHaveLength(0);
  });

  it("devolve erro quando o llama.rn falha", async () => {
    native.llama.initError = new Error("arquivo corrompido");
    const runtime = new AIRuntime();
    expect((await runtime.loadModel("m", PATH, GB)).success).toBe(false);
    expect(runtime.isModelLoaded()).toBe(false);
  });

  // FALHA CONHECIDA: a memória só é medida uma vez por sessão do app.
  it.failing("mede a memória de novo depois que o usuário libera espaço", async () => {
    native.device.usedMemory = 15.5 * GB;
    const runtime = new AIRuntime();
    expect((await runtime.loadModel("m", PATH, GB)).success).toBe(false);

    native.device.usedMemory = 2 * GB;
    expect((await runtime.loadModel("m", PATH, GB)).success).toBe(true);
  });
});

describe("AIRuntime.streamCompletion", () => {
  it("exige um modelo carregado", async () => {
    expect(await new AIRuntime().streamCompletion(messages)).toMatchObject({
      success: false,
      error: { code: "NOT_READY" },
    });
  });

  it("entrega os tokens em ordem e o texto completo", async () => {
    const runtime = await loadedRuntime();
    emits("Olá", ", ", "Karlla");
    const chunks: string[] = [];
    const result = await runtime.streamCompletion(messages, {
      onStreamChunk: (c) => chunks.push(c.token),
    });
    expect(chunks).toEqual(["Olá", ", ", "Karlla"]);
    expect(result).toMatchObject({ success: true, data: { text: "Olá, Karlla" } });
  });

  it("devolve EMPTY quando o modelo não responde nada", async () => {
    const runtime = await loadedRuntime();
    expect(await runtime.streamCompletion(messages)).toMatchObject({
      success: false,
      error: { code: "EMPTY" },
    });
  });

  it("devolve GENERATION_FAILED em erro comum, sem tentar de novo", async () => {
    const runtime = await loadedRuntime();
    native.llama.generation = async () => {
      throw new Error("falha qualquer");
    };
    expect(await runtime.streamCompletion(messages)).toMatchObject({
      success: false,
      error: { code: "GENERATION_FAILED" },
    });
    expect(native.llama.completions).toHaveLength(1);
  });

  it("tenta só mais uma vez quando falta memória", async () => {
    const runtime = await loadedRuntime();
    native.llama.generation = async () => {
      throw new Error("out of memory");
    };
    expect((await runtime.streamCompletion(messages)).success).toBe(false);
    expect(native.llama.completions).toHaveLength(2);
  });

  it("devolve ABORTED quando a geração é cancelada", async () => {
    const runtime = await loadedRuntime();
    const controller = new AbortController();
    native.llama.generation = async (emit) => {
      emit({ token: "parcial" });
      controller.abort();
    };
    expect(
      await runtime.streamCompletion(messages, {
        abortSignal: controller.signal,
      }),
    ).toMatchObject({ success: false, error: { code: "ABORTED" } });
  });

  // FALHA CONHECIDA: o fim retido pelo ThinkTagParser (até 6 caracteres) nunca
  // é liberado, porque o runtime não chama flush().
  it.failing("não perde o fim da resposta com o raciocínio ligado", async () => {
    const runtime = await loadedRuntime();
    emits("Tudo certo por aqui", " sim.");
    expect(
      await runtime.streamCompletion(messages, { enableThinking: true }),
    ).toMatchObject({ data: { text: "Tudo certo por aqui sim." } });
  });

  // FALHA CONHECIDA: o raciocínio só liga se o caminho contém "7b", "13b" ou
  // "70b"; os outros modelos com supportsReasoning ignoram o botão.
  it.failing("liga o raciocínio em um modelo de 4B que o suporta", async () => {
    const runtime = await loadedRuntime("file:///qwen3-4b.gguf", 2.5 * GB);
    emits("resposta");
    await runtime.streamCompletion(messages, { enableThinking: true });
    expect(native.llama.completions[0].enable_thinking).toBe(true);
  });

  // FALHA CONHECIDA: n_ctx reduzido só muda no objeto; o contexto nativo é o mesmo.
  it.failing("recria o contexto com n_ctx menor quando falta memória", async () => {
    const runtime = await loadedRuntime();
    native.llama.generation = async () => {
      throw new Error("out of memory");
    };
    await runtime.streamCompletion(messages);
    expect(native.llama.inits).toHaveLength(2);
    expect(native.llama.inits[1].n_ctx).toBe(
      (native.llama.inits[0].n_ctx as number) / 2,
    );
  });

  // FALHA CONHECIDA: cancelar pelo sinal (o que o botão da tela faz) só ignora
  // os tokens; o modelo continua gerando até o fim.
  it.failing("para o modelo quando o sinal é abortado", async () => {
    const runtime = await loadedRuntime();
    const controller = new AbortController();
    let finish!: () => void;
    native.llama.generation = () => new Promise((r) => (finish = r));
    const generation = runtime.streamCompletion(messages, {
      abortSignal: controller.signal,
    });
    await settle();
    controller.abort();
    await settle();
    const stops = native.llama.stops;
    finish();
    await generation;
    expect(stops).toBe(1);
  });
});
