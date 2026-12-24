import { beforeEach, describe, expect, it, mock } from "bun:test";

let calls: unknown[] = [];
let loaded: object = { success: true };
let sound: number | null = 7;
mock.module("@/shared/ai/speech", () => ({
  loadSpeaking: async () => loaded,
  async synthesize(sentence: string, speaker: number) {
    calls.push({ words: sentence.split(" ").length, speaker });
    return sound;
  },
  play: async (id: number) => void calls.push({ play: id }),
}));
mock.module("@/features/voice/service/voice-choice", () => ({
  speakerOf: (voice: string) => (voice === "masculina" ? 5 : 0),
}));

const { playSample } = await import("@/features/voice/service/voice-sample");

beforeEach(() => {
  calls = [];
  loaded = { success: true };
  sound = 7;
});

describe("voice-sample", () => {
  it("toca uma frase curta com a voz tocada", async () => {
    await playSample("masculina" as never);
    expect(calls).toEqual([{ words: 10, speaker: 5 }, { play: 7 }]);
    calls = [];
    await playSample("feminina" as never);
    expect(calls[0]).toMatchObject({ speaker: 0 });
  });

  it("não toca depois de parada, e avisa quando a voz não abre", async () => {
    sound = null;
    await playSample("feminina" as never);
    expect(calls).toHaveLength(1);
    loaded = { success: false, error: { message: "sem voz" } };
    await expect(playSample("feminina" as never)).rejects.toThrow("sem voz");
  });
});
