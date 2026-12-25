import {
  endSilentCall,
  endVoiceCall,
  forgetSilence,
  getVoiceCall,
  openVoiceCall,
  publishVoice,
} from "@/features/voice/view-model/voice-call";
import { beforeEach, describe, expect, it } from "bun:test";

const voiceOf = (id: string | null) =>
  ({ getConversationId: () => id }) as Parameters<typeof publishVoice>[1];

beforeEach(endVoiceCall);

describe("voice-call (VOZ-74)", () => {
  it("volta para a mesma conversa", () => {
    openVoiceCall({ conversationId: null });
    const { key } = getVoiceCall();
    publishVoice(key, voiceOf("a"));

    openVoiceCall({ conversationId: null });
    openVoiceCall({ conversationId: "a" });
    expect(getVoiceCall()).toMatchObject({ isActive: true, key });
    expect(getVoiceCall().voice).not.toBeNull();
  });

  it("começa outra para outra conversa ou pergunta", () => {
    openVoiceCall({ conversationId: "a" });
    const { key } = getVoiceCall();
    publishVoice(key, voiceOf("a"));

    openVoiceCall({ conversationId: "b" });
    expect(getVoiceCall()).toMatchObject({ key: key + 1, voice: null });
    // The one that ended may still be drawing itself
    publishVoice(key, voiceOf("a"));
    expect(getVoiceCall().voice).toBeNull();

    openVoiceCall({ conversationId: null, question: "Como foi?" });
    expect(getVoiceCall().key).toBe(key + 2);
  });

  it("guarda qual conversa mostrar ao encerrar", () => {
    openVoiceCall({ conversationId: null });
    publishVoice(getVoiceCall().key, voiceOf("a"));
    endVoiceCall();
    expect(getVoiceCall()).toMatchObject({
      isActive: false,
      options: { conversationId: "a" },
      voice: null,
    });
  });

  it("lembra que encerrou pelo silêncio até contar à pessoa (DES-07)", () => {
    openVoiceCall({ conversationId: null });
    endVoiceCall();
    expect(getVoiceCall().hasEndedInSilence).toBe(false);

    openVoiceCall({ conversationId: null });
    endSilentCall();
    expect(getVoiceCall()).toMatchObject({
      isActive: false,
      hasEndedInSilence: true,
    });
    forgetSilence();
    expect(getVoiceCall().hasEndedInSilence).toBe(false);
  });
});
