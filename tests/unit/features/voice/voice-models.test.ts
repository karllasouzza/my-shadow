import { beforeEach, describe, expect, it, mock } from "bun:test";

let hasText = true;
let speech: unknown;

mock.module("@/shared/ai/text-generation", () => ({
  getTextEngine: () => ({ isReady: () => hasText }),
}));
mock.module("@/shared/ai/models", () => ({
  getAvailableModels: async () => ({ success: true, data: [] }),
  autoLoadLastModel: async () => ({ success: false }),
  loadModel: async () => ({ success: false }),
}));
mock.module("@/shared/ai/speech", () => ({ loadSpeech: async () => speech }));

const { loadVoiceModels } =
  await import("@/features/voice/service/voice-models");
const failure = (code: string) => ({ success: false, error: { code } });

beforeEach(() => {
  hasText = true;
});

describe("voice-models", () => {
  it("bloqueia sem memória e sem Whisper", async () => {
    speech = failure("INSUFFICIENT_MEMORY");
    expect(await loadVoiceModels()).toEqual({ missing: "memory" });
  });

  it("pede o download quando falta a voz", async () => {
    speech = failure("NOT_READY");
    expect(await loadVoiceModels()).toEqual({ missing: "voice" });
  });

  it("não abre a voz sem um modelo de texto", async () => {
    hasText = false;
    speech = { success: true, data: "full" };
    expect(await loadVoiceModels()).toEqual({ missing: "text" });
  });

  it("diz quando vai entender um pouco pior", async () => {
    speech = { success: true, data: "light" };
    expect(await loadVoiceModels()).toEqual({ listening: "light" });
  });
});
