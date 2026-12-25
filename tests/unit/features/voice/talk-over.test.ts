import {
  asksForPause,
  isInterruption,
} from "@/features/voice/model/interruption";
import {
  LiveVoiceSession,
  type ListenOptions,
  type VoicePhase,
} from "@/features/voice/model/live-voice-session";
import { afterEach, describe, expect, it } from "bun:test";

/** One second of voice, and a clap that fades at once. */
const AUDIO = new Int16Array(16_000).fill(5_000);
const CLAP = new Int16Array(16_000).fill(9_000, 1_600, 4_000);
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

let session: LiveVoiceSession;
afterEach(() => session?.pause());

/** The person speaks when the test says so, and a sentence ends when it says so. */
function setup({ hasOverlap = true, isSlow = false } = {}) {
  const at = {
    listen: null as ListenOptions | null,
    endTurn: (_: Int16Array | null) => {},
    endSentence: () => {},
    understood: "",
    asked: [] as string[],
    aborted: 0,
    isMicrophoneOff: false,
    spoken: [] as string[],
    calls: [] as string[],
    phases: [] as VoicePhase[],
  };
  session = new LiveVoiceSession({
    listen: (options) => {
      at.listen = options;
      options.onReady?.();
      return new Promise((resolve) => {
        at.endTurn = resolve;
        options.signal.addEventListener("abort", () => resolve(null));
      });
    },
    transcribe: async () => at.understood,
    reply: async (text, signal, onText) => {
      at.asked.push(text);
      signal.addEventListener("abort", () => at.aborted++);
      if (isSlow) {
        await new Promise((resolve) =>
          signal.addEventListener("abort", resolve),
        );
        return { success: true };
      }
      onText("Primeira frase aqui. E a segunda aqui.");
      return { success: true };
    },
    speak: (sentence, onStart) => {
      onStart(1);
      at.spoken.push(sentence);
      return new Promise((resolve) => (at.endSentence = resolve));
    },
    stopSpeaking: () => {
      at.calls.push("stop");
      at.endSentence();
    },
    holdSpeaking: () => at.calls.push("hold"),
    resumeSpeaking: () => at.calls.push("resume"),
    pauseMicrophone: (isPaused) => (at.isMicrophoneOff = isPaused),
    overlap: hasOverlap,
    completes: (before) => before === "Pesquisa na internet.",
    onChange: ({ phase }) => {
      if (at.phases.at(-1) !== phase) at.phases.push(phase);
    },
  });
  const say = async (text: string, audio = AUDIO) => {
    at.listen!.onSpeechStart();
    at.understood = text;
    at.endTurn(audio);
    await settle();
  };
  return { at, say };
}

async function speaking(hasOverlap = true) {
  const test = setup({ hasOverlap });
  session.start();
  await settle();
  await test.say("Oi");
  expect(session.getState().phase).toBe("speaking");
  return test;
}

describe("falar por cima da Sombra", () => {
  it("ouve enquanto ela fala, com o microfone sempre aberto (INT-01, INT-06)", async () => {
    const { at } = await speaking();
    expect(at.listen!.keepOpen).toBe(true);
    expect(at.listen!.isBusy!()).toBe(true);
    at.endSentence();
    await settle();
    at.endSentence();
    await settle();
    expect(session.getState().phase).toBe("listening");
    expect(at.listen!.isBusy!()).toBe(false);
  });

  it("silencia ao ouvir uma voz, antes de entender (INT-02)", async () => {
    const { at } = await speaking();
    at.listen!.onSpeechStart();
    expect(at.calls).toEqual(["hold"]);
    expect(at.aborted).toBe(0);
    expect(session.getState().phase).toBe("hearing");
  });

  it("cancela e responde ao que a pessoa disse (INT-03, INT-04)", async () => {
    const { at, say } = await speaking();
    await say("Sombra, muda o final");
    expect(at.aborted).toBe(1);
    expect(at.calls).toEqual(["hold", "stop"]);
    expect(at.asked).toEqual(["Oi", "Sombra, muda o final"]);
    expect(at.spoken).toEqual(["Primeira frase aqui.", "Primeira frase aqui."]);
  });

  it("cancela assim que entende uma palavra, sem esperar o fim (INT-03)", async () => {
    const { at } = await speaking();
    at.listen!.onSpeechStart();
    at.listen!.onText!("Aham", AUDIO);
    expect(at.aborted).toBe(0);
    at.listen!.onText!("Aham, mas espera", AUDIO);
    expect(at.aborted).toBe(1);
    expect(session.getState()).toMatchObject({
      phase: "hearing",
      heard: "Aham, mas espera",
      reply: "",
    });
  });

  it.each(["", "Uhum.", "Hum-hum", "Aham, ah"])(
    "retoma do mesmo ponto quando ouve só %p (INT-05)",
    async (sound) => {
      const { at, say } = await speaking();
      await say(sound);
      expect(at.calls).toEqual(["hold", "resume"]);
      expect(at.aborted).toBe(0);
      expect(session.getState()).toMatchObject({
        phase: "speaking",
        heard: "Oi",
      });
      // And it still listens
      await say("Chega");
      expect(at.asked).toEqual(["Oi", "Chega"]);
    },
  );

  it("retoma quando era um ruído de máquina (INT-05)", async () => {
    const { at } = await speaking();
    at.listen!.onSpeechStart();
    at.listen!.onNoise();
    expect(at.calls).toEqual(["hold", "resume"]);
    expect(session.getState().phase).toBe("speaking");
  });

  it("retoma depois de uma palma que virou palavra (INT-05)", async () => {
    const { at, say } = await speaking();
    at.listen!.onSpeechStart();
    at.listen!.onText!("Já tá", CLAP);
    expect(at.aborted).toBe(0);
    await say("Já tá", CLAP);
    expect(at.aborted).toBe(0);
    expect(at.calls.at(-1)).toBe("resume");
    expect(session.getState().phase).toBe("speaking");
  });

  it("não prende a próxima resposta em silêncio", async () => {
    const { at } = await speaking();
    at.listen!.onSpeechStart();
    at.endSentence();
    await settle();
    at.endSentence();
    await settle();
    expect(at.calls.at(-1)).toBe("resume");
    expect(session.getState().phase).toBe("hearing");
  });

  it("junta o que a pessoa diz antes de a resposta começar", async () => {
    const { at, say } = setup({ isSlow: true });
    session.start();
    await settle();
    await say("Me conta uma história.");
    expect(session.getState().phase).toBe("thinking");
    await say("de um gato que voa");
    expect(at.asked).toEqual([
      "Me conta uma história.",
      "Me conta uma história de um gato que voa",
    ]);
  });

  it("junta o que faltava em um pedido incompleto", async () => {
    const { at, say } = await speaking();
    await say("Pesquisa na internet.");
    await say("de pão de queijo.");
    await say("Agora outra coisa");
    expect(at.asked.slice(1)).toEqual([
      "Pesquisa na internet.",
      "Pesquisa na internet de pão de queijo.",
      "Agora outra coisa",
    ]);
  });

  it("aceita a interrupção na pergunta de abertura", async () => {
    const { at, say } = setup();
    session.start("O que você vem adiando?");
    await settle();
    expect(at.phases).toEqual(["speaking"]);
    await say("Hoje não");
    expect(at.calls).toEqual(["hold", "stop"]);
    expect(at.asked).toEqual(["Hoje não"]);
  });

  it("sem cancelamento de eco, só ouve depois que ela termina (INT-08)", async () => {
    const { at } = await speaking(false);
    expect(at.listen!.keepOpen).toBe(false);
    const heardBefore = at.listen;
    at.endSentence();
    await settle();
    expect(at.listen).toBe(heardBefore);
    at.endSentence();
    await settle();
    expect(at.listen).not.toBe(heardBefore);
    expect(session.getState().phase).toBe("listening");
  });

  it("um ruído depois da resposta não apaga o texto dela", async () => {
    const { at } = await speaking();
    at.listen!.onSpeechStart();
    at.endSentence();
    await settle();
    at.endSentence();
    await settle();
    at.listen!.onNoise();
    expect(session.getState()).toMatchObject({
      phase: "listening",
      heard: "Oi",
      reply: "Primeira frase aqui. E a segunda aqui.",
    });
  });

  it.each([true, false])(
    "continua a fala do mesmo ponto depois de pausar (INT-14)",
    async (hasOverlap) => {
      const { at } = await speaking(hasOverlap);
      session.suspend();
      expect(at.isMicrophoneOff).toBe(true);
      expect(at.calls).toEqual(["hold"]);
      expect([at.aborted, session.getState().phase]).toEqual([0, "paused"]);
      session.resume();
      expect(at.isMicrophoneOff).toBe(false);
      expect(at.calls).toEqual(["hold", "resume"]);
      expect(session.getState().phase).toBe("speaking");
      at.endSentence();
      await settle();
      expect(at.spoken).toEqual(["Primeira frase aqui.", "E a segunda aqui."]);
    },
  );

  it.each([true, false])(
    "segue em pausa se a resposta acaba nesse meio tempo (INT-14)",
    async (hasOverlap) => {
      const { at } = await speaking(hasOverlap);
      session.suspend();
      at.endSentence();
      await settle();
      at.endSentence();
      await settle();
      expect(session.getState().phase).toBe("paused");
      session.resume();
      expect(session.getState().phase).toBe("listening");
    },
  );

  it("pausa no mesmo ponto quando a pessoa pede (INT-15)", async () => {
    const { at, say } = await speaking();
    at.listen!.onSpeechStart();
    at.listen!.onText!("Pausa", AUDIO);
    await say("Pausa um pouco, por favor");
    expect([at.aborted, at.isMicrophoneOff]).toEqual([0, true]);
    expect(session.getState().phase).toBe("paused");
    session.resume();
    expect(session.getState().phase).toBe("speaking");
    // And it still listens
    await say("Muda o final");
    expect(at.asked).toEqual(["Oi", "Muda o final"]);
  });

  it("pausa também fora da resposta, sem perguntar ao modelo (INT-15)", async () => {
    const { at, say } = setup();
    session.start();
    await settle();
    await say("Sombra, espera um minuto");
    expect(at.asked).toEqual([]);
    expect(session.getState().phase).toBe("paused");
  });

  it("pausar para a voz e a escuta (INT-09)", async () => {
    const { at } = await speaking();
    session.pause();
    await settle();
    expect(at.listen!.signal.aborted).toBe(true);
    expect(at.aborted).toBe(1);
    expect(session.getState().phase).toBe("paused");
  });
});

it("só palavras de verdade interrompem", () => {
  const asks = (text: string) => isInterruption(text, AUDIO);
  expect(["Muda", "Não", "ah, não", "E o gato?"].every(asks)).toBe(true);
  expect(["", "...", "Ahã", "Hmm", "Mm-hmm", "Oh."].some(asks)).toBe(false);
});

it("um som curto só interrompe com um comando", () => {
  expect(isInterruption("Já.", CLAP)).toBe(false);
  expect(isInterruption("Para!", CLAP)).toBe(true);
});

it("só entende como pausa quando o pedido é só esse (INT-15)", () => {
  const pauses = [
    "Pausa.",
    "Sombra, pausa a história",
    "Pode pausar?",
    "Espera aí um pouco",
    "Para, por favor",
    "Só um minuto",
    "Dá uma pausa",
  ];
  expect(pauses.filter((text) => !asksForPause(text))).toEqual([]);
  const others = [
    "Espera, muda o final",
    "Para de chover quando?",
    "Um gato preto",
    "Quero uma história",
    "A história",
    "",
  ];
  expect(others.filter(asksForPause)).toEqual([]);
});
