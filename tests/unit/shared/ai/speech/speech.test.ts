import { beforeEach, describe, expect, it, mock } from "bun:test";

const MB = 1024 ** 2;
const NEEDED = (810 + 280 + 400) * MB;

const phone = {
  memory: NEEDED,
  hasPack: true,
  isCompact: false,
  whisper: ["whisper-base"],
};
const calls: string[] = [];
let breaksSpeaking = false;
let isWhisperOpen = false;

mock.module("@/modules/ai-native", () => ({
  getAvailableMemory: () => phone.memory,
  nativeSpeech: {
    async loadListening(path: string) {
      calls.push(`load ${path}`);
    },
    async loadSpeaking(path: string) {
      calls.push(`load ${path}`);
      if (breaksSpeaking) throw new Error("broken file");
    },
    async transcribe(pcm: Uint8Array) {
      return `full ${pcm.length}`;
    },
    stopSpeaking: () => calls.push("stop"),
    async endSpeaking() {},
    async releaseSpeech() {
      calls.push("release");
    },
  },
}));
mock.module("@/shared/ai/log", () => ({ aiInfo() {}, aiError() {} }));
mock.module("@/shared/ai/models", () => ({
  WHISPER_CATALOG: [
    { id: "whisper-base", estimatedRamBytes: 2 },
    { id: "whisper-tiny", estimatedRamBytes: 1 },
  ],
  isVoicePackDownloaded: () => phone.hasPack,
  getVoicePath: (part: string) => part,
  getListeningModel: () =>
    phone.hasPack || phone.isCompact
      ? {
          path: phone.isCompact ? "compact" : "listening",
          isCompact: phone.isCompact,
        }
      : null,
  getAvailableModels: async () => ({
    success: true,
    data: phone.whisper.map((id) => ({ id })),
  }),
  autoLoadLastModel: async () => ({ success: false }),
  async loadModel(id: string) {
    calls.push(`load ${id}`);
    isWhisperOpen = true;
    return { success: true };
  },
}));
mock.module("@/shared/ai/stt", () => ({
  getActiveContext: () => ({
    success: true,
    data: {
      transcribeData: () => ({
        stop: async () => {},
        promise: Promise.resolve({ result: "light" }),
      }),
    },
  }),
  getWhisperRuntime: () => ({
    isModelLoaded: () => isWhisperOpen,
    async unloadModel() {
      calls.push("unload whisper");
      isWhisperOpen = false;
    },
  }),
}));

const {
  hasReliablePeriods,
  loadListening,
  releaseListening,
  loadSpeaking,
  loadSpeech,
  releaseSpeech,
  transcribe,
} = await import("@/shared/ai/speech");

const audio = new Int16Array(8);
const heard = () => transcribe(audio, new AbortController().signal);

beforeEach(async () => {
  isWhisperOpen = false;
  breaksSpeaking = false;
  await releaseSpeech();
  Object.assign(phone, {
    memory: NEEDED,
    hasPack: true,
    isCompact: false,
    whisper: ["whisper-base"],
  });
  calls.length = 0;
});

describe("speech", () => {
  it("usa a escuta completa quando cabe", async () => {
    expect(await loadSpeech()).toEqual({ success: true, data: "full" });
    expect(calls).toEqual(["load listening", "load speaking"]);
    expect(await heard()).toBe("full 16");
  });

  it("exige 400 MB de folga", async () => {
    phone.memory = NEEDED - 1;
    expect(await loadSpeech()).toEqual({ success: true, data: "light" });
    expect(calls).not.toContain("load listening");
  });

  it("a escuta leve exige menos memória", async () => {
    phone.isCompact = true;
    phone.memory = NEEDED - 500 * MB;
    expect(await loadSpeech()).toEqual({ success: true, data: "full" });
    expect(calls).toEqual(["load compact", "load speaking"]);
    // The turn must not end early at a period in the middle of a sentence
    expect(hasReliablePeriods()).toBe(false);
    await releaseSpeech();
    phone.isCompact = false;
    phone.memory = NEEDED;
    await loadSpeech();
    expect(hasReliablePeriods()).toBe(true);
  });

  it("o ditado funciona só com a escuta leve", async () => {
    Object.assign(phone, { hasPack: false, isCompact: true, whisper: [] });
    expect(await loadListening()).toEqual({ success: true, data: "full" });
    expect(await loadSpeech()).toMatchObject({ success: false });
  });

  it("usa o Whisper quando a memória não basta", async () => {
    phone.memory = 600 * MB;
    phone.whisper = ["whisper-base", "whisper-tiny"];
    expect(await loadSpeech()).toEqual({ success: true, data: "light" });
    expect(calls).toEqual(["load whisper-tiny", "load speaking"]);
    expect(await heard()).toBe("light");
  });

  it("não abre sem memória e sem Whisper", async () => {
    phone.memory = 600 * MB;
    phone.whisper = [];
    expect(await loadSpeech()).toMatchObject({
      success: false,
      error: {
        code: "INSUFFICIENT_MEMORY",
        message:
          "Não há memória livre para ouvir você. Feche outros apps e tente de novo.",
      },
    });
    expect(calls).toEqual([]);
  });

  it("não abre sem o pacote de voz", async () => {
    phone.hasPack = false;
    expect(await loadSpeech()).toMatchObject({ error: { code: "NOT_READY" } });
  });

  it("libera os modelos ao fechar", async () => {
    await loadSpeech();
    calls.length = 0;
    const closing = releaseSpeech();
    expect(calls).toEqual(["stop"]);
    await closing;
    expect(calls).toEqual(["stop", "release"]);

    await loadSpeech();
    expect(calls).toContain("load listening");
  });

  it("fecha o Whisper só quando foi a voz que abriu", async () => {
    phone.memory = 600 * MB;
    await loadSpeech();
    await releaseSpeech();
    expect(calls).toContain("unload whisper");

    calls.length = 0;
    isWhisperOpen = true;
    await loadSpeech();
    await releaseSpeech();
    expect(calls).not.toContain("unload whisper");
  });

  it("devolve a memória quando a fala não abre", async () => {
    breaksSpeaking = true;
    expect(await loadSpeech()).toMatchObject({
      error: { code: "LOAD_FAILED" },
    });
    expect(calls.at(-1)).toBe("release");
  });

  it("fechar durante a abertura não deixa modelos abertos", async () => {
    await Promise.all([loadSpeech(), releaseSpeech()]);
    expect(calls).toEqual([
      "stop",
      "load listening",
      "load speaking",
      "release",
    ]);
  });

  it("abre só a fala para ouvir uma amostra", async () => {
    expect((await loadSpeaking()).success).toBe(true);
    expect(calls).toEqual(["load speaking"]);
    // The conversation does not open it twice
    await loadSpeech();
    expect(calls).toEqual(["load speaking", "load listening"]);
  });

  it("para ditar, abre só a escuta e libera no fim", async () => {
    phone.memory = NEEDED - 280 * MB;
    expect(await loadListening()).toMatchObject({ data: "full" });
    expect(calls).toEqual(["load listening"]);
    await releaseListening();
    expect(calls).toEqual(["load listening", "release"]);
  });

  it("o fim do ditado não fecha uma conversa por voz", async () => {
    await loadListening();
    await loadSpeech();
    await releaseListening();
    expect(calls).toEqual(["load listening", "load speaking"]);
  });

  it("para ditar sem o pacote de voz, usa o Whisper ou pede o download", async () => {
    phone.hasPack = false;
    expect(await loadListening()).toMatchObject({ data: "light" });
    await releaseSpeech();
    phone.whisper = [];
    expect(await loadListening()).toMatchObject({
      success: false,
      error: { code: "NOT_READY" },
    });
  });
});
