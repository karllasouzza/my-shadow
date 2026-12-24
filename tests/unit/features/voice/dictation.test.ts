import { FRAME_MS, SAMPLE_RATE } from "@/features/voice/model/turn-detector";
import { beforeEach, describe, expect, it, mock } from "bun:test";

let calls: string[] = [];
let shown: string[] = [];
let heard: number[] = [];
let loading: Promise<object> = Promise.resolve({ success: true });
const opened = (data: string) => Promise.resolve({ success: true, data });
mock.module("@/shared/ai/speech", () => ({
  loadListening: () => loading,
  releaseListening: async () => void calls.push("release"),
}));
mock.module("@/features/voice/service/transcriber", () => ({
  async transcribeTurn(audio: Int16Array) {
    heard.push(audio.length);
    return audio.some((sample) => sample !== 0) ? `parte ${heard.length}` : "";
  },
}));
mock.module("@/features/voice/service/microphone", () => ({
  openMicrophone: async () => () => {},
  joinFrames: (frames: Int16Array[]) =>
    Int16Array.from(frames.flatMap((frame) => [...frame])),
}));

const { startDictation } = await import("@/features/voice/service/dictation");

const SIZE = (SAMPLE_RATE * FRAME_MS) / 1_000;
const voice = () => new Int16Array(SIZE).fill(3_000);
const quiet = () => new Int16Array(SIZE).fill(1);

async function start() {
  let push: (frame: Int16Array) => void = () => {};
  const { dictation } = await startDictation(
    (text) => void shown.push(text),
    async (onFrame) => {
      push = onFrame;
      return () => void calls.push("close");
    },
  );
  return { dictation, push: (frame: Int16Array) => push(frame) };
}

beforeEach(() => {
  calls = [];
  heard = [];
  shown = [];
  loading = Promise.resolve({ success: true });
});

describe("dictation", () => {
  it("guarda o que foi dito enquanto o modelo abre", async () => {
    let finishLoading = (_: object) => {};
    loading = new Promise((resolve) => (finishLoading = resolve));
    const { dictation, push } = await start();
    push(voice());
    const text = dictation.finish();
    await Bun.sleep(1);
    expect(heard).toEqual([]);

    finishLoading({ success: true });
    expect(await text).toBe("parte 1");
    expect(heard).toEqual([SIZE]);
    expect(calls).toEqual(["close", "release"]);
  });

  it("divide uma fala longa no momento mais quieto, sem perder nada", async () => {
    const { dictation, push } = await start();
    for (let i = 0; i < 300; i++) push(i === 170 ? quiet() : voice());
    expect(await dictation.finish()).toBe("parte 1 parte 2");
    expect(heard).toEqual([170 * SIZE, 130 * SIZE]);
  });

  it("mostra o texto enquanto a pessoa fala, e entrega o da fala inteira", async () => {
    loading = opened("full");
    const { dictation, push } = await start();
    await Bun.sleep(1);
    for (let i = 0; i < 8; i++) push(voice());
    await Bun.sleep(1);
    expect(shown).toEqual(["parte 1"]);
    for (let i = 0; i < 4; i++) push(voice());
    expect(await dictation.finish()).toBe("parte 2");
    expect(heard).toEqual([8 * SIZE, 12 * SIZE]);
  });

  it("não mostra ao vivo com o Whisper, que é lento", async () => {
    loading = opened("light");
    const { dictation, push } = await start();
    await Bun.sleep(1);
    for (let i = 0; i < 20; i++) push(voice());
    await Bun.sleep(1);
    expect(shown).toEqual([]);
    dictation.cancel();
  });

  it("cancelar não transcreve", async () => {
    const { dictation, push } = await start();
    push(voice());
    dictation.cancel();
    await Bun.sleep(1);
    expect(heard).toEqual([]);
    expect(calls).toEqual(["close", "release"]);
  });

  it("falha quando o modelo não abre, e libera a memória", async () => {
    loading = Promise.resolve({ success: false, error: { message: "x" } });
    const { dictation, push } = await start();
    push(voice());
    expect(dictation.finish()).rejects.toThrow();
    await Bun.sleep(1);
    expect(calls).toEqual(["close", "release"]);
  });
});
