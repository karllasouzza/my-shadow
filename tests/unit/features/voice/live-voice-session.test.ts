import {
  LiveVoiceSession,
  NOTICES,
  type VoicePhase,
  type VoiceSessionDeps,
} from "@/features/voice/model/live-voice-session";
import { describe, expect, it } from "bun:test";

const AUDIO = new Int16Array([1]);
/** Loud for long enough to interrupt the cat. */
const VOICE = new Int16Array(16_000).fill(3_000);
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

function untilAborted(signal: AbortSignal): Promise<null> {
  return new Promise((resolve) => {
    if (signal.aborted) resolve(null);
    signal.addEventListener("abort", () => resolve(null));
  });
}

/** Hears the given turns and then waits in silence. */
function setup(turns: string[], overrides: Partial<VoiceSessionDeps> = {}) {
  const phases: VoicePhase[] = [];
  const spoken: string[] = [];
  const pending = [...turns];
  let heard = "";

  const session = new LiveVoiceSession({
    listen: async ({ signal, onReady, onSpeechStart }) => {
      onReady?.();
      const next = pending.shift();
      if (next === undefined) return untilAborted(signal);
      onSpeechStart();
      heard = next;
      return AUDIO;
    },
    transcribe: async () => heard,
    reply: async (_text, _signal, onText) => {
      onText("Primeira frase aqui. ");
      onText("Primeira frase aqui. E a segunda");
      return { success: true };
    },
    speak: async (sentence, onStart) => {
      onStart(1);
      spoken.push(sentence);
    },
    stopSpeaking: () => {},
    holdSpeaking: () => {},
    resumeSpeaking: () => {},
    pauseMicrophone: () => {},
    onChange: ({ phase }) => {
      if (phases.at(-1) !== phase) phases.push(phase);
    },
    ...overrides,
  });
  return { session, phases, spoken };
}

describe("LiveVoiceSession", () => {
  it("listens, answers aloud in order and listens again", async () => {
    const { session, phases, spoken } = setup(["Oi"]);
    session.start();
    await settle();

    expect(phases).toEqual([
      "listening",
      "hearing",
      "transcribing",
      "thinking",
      "speaking",
      "listening",
    ]);
    expect(spoken).toEqual(["Primeira frase aqui.", "E a segunda"]);
    expect(session.getState().heard).toBe("Oi");
    session.pause();
  });

  it("says the opening before listening", async () => {
    const { session, phases, spoken } = setup([]);
    session.start("O que você vem adiando?");
    await settle();
    expect(phases).toEqual(["speaking", "listening"]);
    expect(spoken).toEqual(["O que você vem adiando?"]);
    session.pause();
  });

  it("passa adiante o que foi dito até a pausa, e avisa quando continua", async () => {
    const drafts: string[] = [];
    let ears: Parameters<VoiceSessionDeps["listen"]>[0];
    const { session } = setup([], {
      listen: (options) => {
        ears = options;
        return untilAborted(options.signal);
      },
      draftReply: (text) => drafts.push(text),
      dropDraft: () => drafts.push("-"),
    });
    session.start();
    await settle();
    ears!.onPause!("Hoje eu");
    ears!.onResume!();
    ears!.onPause!("");
    ears!.onPause!("Espera um pouco.");
    ears!.onNoise();
    session.pause();
    expect(drafts).toEqual(["Hoje eu", "-", "-", "-"]);
  });

  it("junta o pedido quando a pessoa continua por cima da abertura", async () => {
    const asked: string[] = [];
    const turns = ["Queria falar.", "Da minha viagem."];
    let end = () => {};
    const { session } = setup([], {
      overlap: true,
      listen: async ({ signal, onSpeechStart, onText }) => {
        if (turns.length === 0) return untilAborted(signal);
        if (turns.length === 1) await settle();
        onSpeechStart();
        if (turns.length === 1) onText?.(turns[0], VOICE);
        return VOICE;
      },
      transcribe: async () => turns.shift()!,
      reply: async (text, signal, _onText, onWait) => {
        asked.push(text);
        onWait("Hum…");
        await untilAborted(signal);
        return { success: true };
      },
      speak: (_sentence, onStart) => {
        onStart(1);
        return new Promise((resolve) => (end = resolve));
      },
      stopSpeaking: () => end(),
    });
    session.start();
    await settle();
    await settle();
    await settle();
    expect(asked).toEqual(["Queria falar.", "Queria falar Da minha viagem."]);
    session.pause();
  });

  it("não abre quando a frase já está escrita e só falta o som", async () => {
    let offers = 0;
    let makeSound = () => {};
    const { session } = setup(["Oi"], {
      lateOpener: () => {
        offers += 1;
        return "Estou pensando…";
      },
      speak: (_sentence, onStart) => {
        onStart(1);
        return new Promise((resolve) => (makeSound = resolve));
      },
      reply: async (_text, _signal, onText) => {
        onText("Primeira frase aqui. E a");
        await Bun.sleep(2_050);
        return { success: true };
      },
      stopSpeaking: () => makeSound(),
    });
    session.start();
    await Bun.sleep(2_020);
    expect(offers).toBe(0);
    session.pause();
  });

  it("não abre depois de interrompida", async () => {
    let offers = 0;
    const { session } = setup(["Oi"], {
      lateOpener: () => {
        offers += 1;
        return "Estou pensando…";
      },
      reply: async (_text, signal) => {
        await untilAborted(signal);
        return { success: true };
      },
    });
    session.start();
    await settle();
    session.pause();
    await Bun.sleep(2_020);
    expect(offers).toBe(0);
  });

  it("asks to repeat when nothing was understood", async () => {
    const { session } = setup([""]);
    session.start();
    await settle();
    expect(session.getState()).toMatchObject({
      phase: "listening",
      notice: NOTICES.unclear,
    });
    session.pause();
  });

  it("goes back to listening when the answer is interrupted", async () => {
    let endSpeech = () => {};
    let replySignal: AbortSignal | undefined;
    const spoken: string[] = [];
    const { session } = setup(["Oi"], {
      reply: async (_text, signal, onText) => {
        replySignal = signal;
        onText("Primeira frase aqui. E a segunda aqui. ");
        await untilAborted(signal);
        return { success: false, message: "cancelada" };
      },
      speak: (sentence, onStart) => {
        onStart(1);
        spoken.push(sentence);
        return new Promise((resolve) => {
          endSpeech = resolve;
        });
      },
      stopSpeaking: () => endSpeech(),
    });
    session.start();
    await settle();
    expect(session.getState().phase).toBe("speaking");

    session.interrupt();
    await settle();
    expect(replySignal?.aborted).toBe(true);
    expect(spoken).toEqual(["Primeira frase aqui."]);
    expect(session.getState()).toMatchObject({
      phase: "listening",
      notice: null,
    });
    session.pause();
  });

  it("stops everything on pause and can start again", async () => {
    const { session } = setup([]);
    session.start();
    await settle();
    session.pause();
    await settle();
    expect(session.getState().phase).toBe("paused");
    session.start();
    await settle();
    expect(session.getState().phase).toBe("listening");
    session.pause();
  });

  it("keeps the written answer when it cannot be said aloud", async () => {
    let attempts = 0;
    const { session } = setup(["Oi"], {
      speak: async () => {
        attempts += 1;
        throw new Error();
      },
    });
    session.start();
    await settle();
    expect(attempts).toBe(1);
    expect(session.getState().reply).toBe("Primeira frase aqui. E a segunda");
  });

  it("does not start listening when the opening cannot be said", async () => {
    const { session, phases } = setup([], {
      speak: () => Promise.reject(new Error()),
    });
    session.start("O que você vem adiando?");
    await settle();
    expect(phases).toEqual(["speaking", "paused"]);
    expect(session.getState().notice).toBe(NOTICES.speech);
  });

  it("pauses and explains when a step fails", async () => {
    const cases: [Partial<VoiceSessionDeps>, string][] = [
      [{ listen: async () => null }, NOTICES.idle],
      [{ listen: () => Promise.reject(new Error()) }, NOTICES.microphone],
      [
        { transcribe: () => Promise.reject(new Error()) },
        NOTICES.transcription,
      ],
      [{ reply: () => Promise.reject(new Error()) }, NOTICES.reply],
      [{ speak: () => Promise.reject(new Error()) }, NOTICES.speech],
    ];
    for (const [overrides, notice] of cases) {
      const { session } = setup(["Oi"], overrides);
      session.start();
      await settle();
      expect(session.getState()).toMatchObject({ phase: "paused", notice });
    }
  });
});

describe("live-voice-session", () => {
  it("fala a primeira frase com a resposta ainda sendo escrita", async () => {
    let endReply = () => {};
    const { session, spoken } = setup(["Oi"], {
      reply: async (_text, _signal, onText) => {
        onText("Primeira frase aqui. E a seg");
        await new Promise<void>((resolve) => (endReply = resolve));
        return { success: true };
      },
    });
    session.start();
    await settle();
    expect(spoken).toEqual(["Primeira frase aqui."]);
    endReply();
    await settle();
    session.pause();
  });

  it("avisa cada frase antes da vez dela", async () => {
    const prepared: string[] = [];
    let endFirst = () => {};
    const { session } = setup(["Oi"], {
      prepareSpeech: (sentence) => prepared.push(sentence),
      speak: () => new Promise((resolve) => (endFirst = resolve)),
    });
    session.start();
    await settle();
    expect(prepared).toEqual(["Primeira frase aqui.", "E a segunda"]);
    endFirst();
    session.pause();
  });

  it("pausa e avisa quando não consegue falar", async () => {
    const { session } = setup(["Oi"], {
      speak: () => Promise.reject(new Error()),
    });
    session.start();
    await settle();
    expect(session.getState()).toMatchObject({
      phase: "paused",
      notice: "Não consegui falar em voz alta. O texto ficou na tela.",
      reply: "Primeira frase aqui. E a segunda",
    });
  });

  it("pede para repetir quando não entende", async () => {
    const { session } = setup([""]);
    session.start();
    await settle();
    expect(session.getState()).toMatchObject({
      phase: "listening",
      notice: "Não entendi. Pode falar de novo?",
    });
    session.pause();
  });
});

describe("live-voice-session", () => {
  it("mostra só a linha que está sendo dita e a próxima", async () => {
    let endSpeech = () => {};
    let startSound = () => {};
    const { session } = setup(["Oi"], {
      reply: async (_text, _signal, onText) => {
        onText("Primeira frase aqui. E a segunda aqui. Agora vem a terceira.");
        return { success: true };
      },
      speak: (_sentence, onStart) => {
        startSound = () => onStart(1);
        return new Promise((resolve) => (endSpeech = resolve));
      },
    });
    session.start();
    await settle();
    const caption = () => session.getState().caption;
    // Its sound is still being made
    expect(caption()).toEqual(["", "Primeira frase aqui."]);
    expect(session.getState().phase).toBe("thinking");
    startSound();
    expect(session.getState().phase).toBe("speaking");
    expect(caption()).toEqual(["Primeira frase aqui.", "E a segunda aqui."]);
    endSpeech();
    await settle();
    expect(caption()[0]).toBe("Primeira frase aqui.");
    startSound();
    expect(caption()).toEqual(["E a segunda aqui.", "Agora vem a terceira."]);
    endSpeech();
    await settle();
    startSound();
    expect(caption()).toEqual(["Agora vem a terceira.", ""]);
    endSpeech();
    await settle();
    // The end of the answer stays while she listens
    expect(caption()).toEqual(["Agora vem a terceira.", ""]);
    session.pause();
  });

  it("mostra o que a pessoa diz enquanto ela fala, e desfaz se era ruído", async () => {
    let options!: Parameters<VoiceSessionDeps["listen"]>[0];
    const { session } = setup([], {
      listen: (given) => {
        options = given;
        given.onReady?.();
        return untilAborted(given.signal);
      },
    });
    session.start("Como foi seu dia?");
    await settle();
    options.onSpeechStart();
    options.onText!("Foi bom", new Int16Array(1));
    expect(session.getState()).toMatchObject({
      phase: "hearing",
      heard: "Foi bom",
      reply: "",
    });
    options.onNoise();
    expect(session.getState()).toMatchObject({
      phase: "listening",
      heard: "",
      reply: "Como foi seu dia?",
    });
    session.pause();
    options.onText!("tarde demais", new Int16Array(1));
    expect(session.getState().heard).toBe("");
  });

  it("diz a abertura em trechos, e avisa uma vez que começou (PRO-06)", async () => {
    let starts = 0;
    const { session, spoken } = setup([]);
    session.start(
      "Você queria estudar mais nesta semana. O que costuma atrapalhar?",
      null,
      () => starts++,
    );
    await settle();
    expect(spoken).toEqual([
      "Você queria estudar mais nesta semana.",
      "O que costuma atrapalhar?",
    ]);
    expect(starts).toBe(1);
    session.pause();
  });

  it("fala numa pausa e volta a ouvir, sem perder quem fala por cima (PRO-19)", async () => {
    let hear = (_: Int16Array | null) => {};
    let release = () => {};
    const microphone: boolean[] = [];
    const answered: string[] = [];
    const deps: Partial<VoiceSessionDeps> = {
      overlap: true,
      listen: ({ signal, onReady, onSpeechStart }) =>
        new Promise((resolve) => {
          onReady?.();
          hear = (audio) => {
            onSpeechStart();
            resolve(audio);
          };
          signal.addEventListener("abort", () => resolve(null));
        }),
      transcribe: async () => "Para, eu quero falar.",
      speak: (_sentence, onStart) => {
        onStart(1);
        return new Promise((resolve) => (release = resolve));
      },
      stopSpeaking: () => release(),
      pauseMicrophone: (value) => microphone.push(value),
      reply: async (text) => {
        answered.push(text);
        return { success: true };
      },
    };
    const { session } = setup([], deps);
    session.start();
    await settle();
    let starts = 0;
    let told = session.nudge("Qual parte pesa mais?", () => starts++);
    await settle();
    expect(session.getState()).toMatchObject({
      phase: "speaking",
      reply: "Qual parte pesa mais?",
    });
    // One at a time
    expect(await session.nudge("Outra?", () => starts++)).toBe("failed");
    release();
    expect(await told).toBe("said");
    expect(session.getState().phase).toBe("listening");
    expect(starts).toBe(1);

    told = session.nudge("Qual parte pesa mais?", () => starts++);
    await settle();
    hear(VOICE);
    expect(await told).toBe("cut");
    await settle();
    expect(answered).toEqual(["Para, eu quero falar."]);
    // With the echo taken out, the microphone stays open
    expect(microphone).toEqual([]);
    session.pause();
    expect(await session.nudge("Oi?", () => starts++)).toBe("failed");
  });

  it("fecha o microfone na fala da pausa quando ouviria a si mesma (PRO-19)", async () => {
    const log: string[] = [];
    const { session } = setup([], {
      overlap: false,
      pauseMicrophone: (value) => log.push(value ? "close" : "open"),
      speak: async (sentence, onStart) => {
        onStart(1);
        log.push(sentence);
      },
    });
    session.start();
    await settle();
    expect(await session.nudge("Estou aqui.", () => {})).toBe("said");
    expect(log).toEqual(["close", "Estou aqui.", "open"]);
    expect(session.getState().phase).toBe("listening");
    session.pause();
  });

  it.each(["said", "failed", "cut"] as const)(
    "mantém a pausa e o microfone fechado ao terminar a fala da pausa (%s)",
    async (result) => {
      let muted = false;
      const { session } = setup([], {
        overlap: false,
        pauseMicrophone: (value) => (muted = value),
        speak: async (_, onStart) => {
          onStart(1);
          if (result === "failed") throw new Error("no sound");
        },
      });
      session.start();
      const told = session.nudge("Estou aqui.", () => {});
      if (result === "cut") session.pause();
      else session.suspend();
      expect(await told).toBe(result);
      expect(session.getState().phase).toBe("paused");
      expect(muted).toBe(true);
      expect(session.canGoOn).toBe(result !== "cut");

      if (result === "cut") session.start();
      else session.resume();
      expect(muted).toBe(false);
      expect(session.getState().phase).toBe("listening");
      session.pause();
    },
  );

  it("o fim da fala interrompida não muda a abertura de uma nova chamada", async () => {
    const opening = Promise.withResolvers<void>();
    const { session } = setup([], {
      speak: async (sentence) => {
        if (sentence === "Bom dia.") await opening.promise;
      },
    });
    session.start();
    const told = session.nudge("Estou aqui.", () => {});
    session.pause();
    session.start("Bom dia.");
    expect(await told).toBe("cut");
    expect(session.getState().phase).toBe("speaking");
    session.suspend();
    expect(session.canGoOn).toBe(true);
    opening.resolve();
    session.pause();
  });

  it("não conta como dita a fala que ficou sem som", async () => {
    const { session } = setup([], {
      speak: async () => {
        throw new Error("no sound");
      },
    });
    session.start();
    await settle();
    expect(await session.nudge("Estou aqui.", () => {})).toBe("failed");
    expect(session.getState().phase).toBe("listening");
    session.pause();
  });
});
