/** Geração de texto pelo TextEngine. Fila e falta de memória: engine.test.ts. */
import { TextEngine } from "@/shared/ai/text-generation/engine";
import type { StreamEvent } from "@/shared/ai/text-generation/types";
import { GB, native, settle } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";

const PATH = "file:///documents/models/m.gguf";
const messages = [{ role: "user" as const, content: "Oi" }];

/** Faz o modelo simulado emitir estes tokens. */
function emits(...tokens: string[]) {
  native.llama.generation = async (emit) => {
    for (const token of tokens) emit({ token });
  };
}

async function loadedEngine() {
  const engine = new TextEngine();
  expect((await engine.loadModel("m", PATH, GB)).success).toBe(true);
  return engine;
}

beforeEach(() => {
  native.reset();
  Object.assign(native.device, { totalMemory: 16 * GB, usedMemory: 2 * GB });
});

describe("TextEngine.loadModel", () => {
  it("libera o modelo anterior ao trocar", async () => {
    const engine = await loadedEngine();
    await engine.loadModel("n", "file:///n.gguf", GB);
    expect(native.llama.releases).toBe(1);
    expect(String(engine.getState().modelId)).toBe("n");
  });

  it("devolve erro quando o llama.rn falha", async () => {
    native.llama.initError = new Error("arquivo corrompido");
    const engine = new TextEngine();
    expect(await engine.loadModel("m", PATH, GB)).toMatchObject({
      success: false,
      error: { code: "LOAD_FAILED" },
    });
    expect(engine.isReady()).toBe(false);
  });

  it("mede a memória de novo depois que o usuário libera espaço", async () => {
    const engine = new TextEngine();
    native.device.usedMemory = 15 * GB;
    await engine.loadModel("m", PATH, GB);
    await engine.unloadModel();
    native.device.usedMemory = 2 * GB;
    await engine.loadModel("m", PATH, GB);

    const [before, after] = native.llama.inits.map(({ n_ctx }) => n_ctx);
    expect(Number(after)).toBeGreaterThan(Number(before));
  });
});

describe("TextEngine.generate", () => {
  it("exige um modelo carregado", async () => {
    expect(await new TextEngine().generate(messages, {})).toMatchObject({
      success: false,
      error: { code: "MODEL_NOT_LOADED" },
    });
  });

  it("entrega os tokens em ordem e o texto completo", async () => {
    const engine = await loadedEngine();
    emits("Olá", ", ", "Karlla");
    const events: StreamEvent[] = [];
    const result = await engine.generate(messages, {
      onEvent: (event) => events.push(event),
    });
    expect(events.flatMap((e) => (e.type === "text" ? [e.token] : []))).toEqual(
      ["Olá", ", ", "Karlla"],
    );
    expect(result).toMatchObject({
      success: true,
      data: { text: "Olá, Karlla" },
    });
  });

  it("não tenta de novo em erro comum", async () => {
    const engine = await loadedEngine();
    native.llama.generation = async () => {
      throw new Error("falha qualquer");
    };
    expect(await engine.generate(messages, {})).toMatchObject({
      success: false,
      error: { code: "GENERATION_FAILED" },
    });
    expect(native.llama.completions).toHaveLength(1);
  });

  it("com o raciocínio ligado, separa as partes e não perde o fim", async () => {
    const engine = await loadedEngine();
    emits("<think>pens", "ando</th", "ink>Tudo certo", " sim <");
    expect(
      await engine.generate(messages, { enableThinking: true }),
    ).toMatchObject({
      data: { text: "Tudo certo sim <", reasoning: "pensando" },
    });
    expect(native.llama.completions[0].enable_thinking).toBe(true);
  });

  it("para o modelo quando o sinal é abortado", async () => {
    const engine = await loadedEngine();
    const controller = new AbortController();
    let finish!: () => void;
    native.llama.generation = () => new Promise((r) => (finish = r));
    const generation = engine.generate(messages, {
      abortSignal: controller.signal,
    });
    await settle();
    controller.abort();
    expect(native.llama.stops).toBe(1);
    finish();
    expect(await generation).toMatchObject({
      success: false,
      error: { code: "ABORTED" },
    });
  });
});
