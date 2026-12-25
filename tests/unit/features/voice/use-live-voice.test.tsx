import { observable } from "@legendapp/state";
import { beforeEach, describe, expect, it, jest, mock } from "bun:test";
import React from "react";
// @ts-expect-error react-test-renderer ships no types
import { act, create } from "react-test-renderer";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let log: string[] = [];
let onAppState: (status: string) => void = () => {};
let isChatAnswering = false;
let heard: ((audio: Int16Array) => void) | null = null;
let isLive = false;
let models: object = { listening: "full" };
let finishLoading = () => {};

mock.module("react-native", () => ({
  Platform: { OS: "android" },
  AppState: {
    currentState: "active",
    addEventListener: (_: string, listener: typeof onAppState) => {
      onAppState = listener;
      return { remove() {} };
    },
  },
}));
mock.module("react-native-reanimated", () => ({
  useSharedValue: () => React.useRef({ set() {} }).current,
}));
mock.module("expo-audio", () => ({
  AudioModule: {
    getRecordingPermissionsAsync: async () => ({ granted: true }),
  },
}));
/** What the notice of the call does. Null where Android does not allow it. */
let press: ((action: "pause" | "resume" | "end") => void) | null = null;
let canStayAlive = false;
mock.module("@/features/voice/service/live-call", () => ({
  keepCallAlive: async (onAction: typeof press) => {
    if (!canStayAlive) return null;
    press = onAction;
    return {
      setPaused: (value: boolean) => void log.push(`notice paused ${value}`),
      end: () => void log.push("remove notice"),
    };
  },
}));
mock.module("@/database/chat", () => ({
  default: observable({ conversations: {} }),
}));
mock.module("@/features/chat/model/chat-message", () => ({
  createChatMessage: (role: string, content: string) => ({ role, content }),
}));
type ListenOptions =
  import("@/features/voice/model/live-voice-session").ListenOptions;
interface Saved {
  role: string;
  content: string;
  helpRisk?: string;
  isProactive?: boolean;
}
let saved: Saved[] = [];
let ears: Pick<ListenOptions, "onPause" | "onResume"> = {};
/** Sounds ready to be said at once. */
let recorded: string[] = [];
let rehearsed: string[] = [];
let stopped: boolean[] = [];
/** Holds the end of the answer of the model. */
let writing: Promise<void> | null = null;
const conversation = {
  create: () => "a",
  addMessage: (_: string, message: Saved) => void saved.push(message),
  getMessages: () => saved,
};
let said = "Oi";
let hearing: Promise<string> | null = null;
let spoken: string[] = [];
let asked: { conversationId?: string } = {};
let prompt: { role: string; content: string }[] = [];
let kept: unknown[] = [];
let keptResult: object = {};
let story: object | undefined;
let action: object | null = null;
let isSearching = false;
let onLostAudio = () => {};
let releaseSentence: (() => void) | null = null;
let holdSpeech = false;
mock.module("@/features/chat/view-model/hooks/useConversation", () => ({
  useConversation: () => conversation,
}));
let topicsOn = false;
let opening: { kind: string; item: string; text: string } | null = null;
mock.module("@/features/voice/service/voice-choice", () => ({
  bringsUpTopics: () => topicsOn,
}));
mock.module("@/features/voice/service/topics", () => ({
  findOpening: () => opening,
  rememberOpening: ({ item }: { item: string }) =>
    void log.push(`remember ${item}`),
  nudgeCounts: () => undefined,
  countNudge: (result: string) => void log.push(`nudge ${result}`),
}));
mock.module("@/shared/memory", () => ({
  recall: (messages: unknown[]) => ({
    messages: topicsOn ? messages : [],
    memoryIds: [],
  }),
  startWithPinned: (messages: unknown[]) => messages,
}));
mock.module("@/features/voice/service/transcriber", () => ({
  transcribeTurn: async () => "Oi",
  isTurnFinished: () => false,
  completesSearch: () => false,
}));
mock.module("@/features/voice/service/microphone", () => ({
  openMicrophone: async () => () => {},
  createEars: () => ({
    listen: ({ signal, onText, onReady, onPause, onResume }: ListenOptions) => {
      log.push("listen");
      onReady?.();
      isLive = !!onText;
      ears = { onPause, onResume };
      return new Promise((resolve) => {
        heard = resolve;
        signal.addEventListener("abort", () => {
          log.push("close microphone");
          resolve(null);
        });
      });
    },
    setMuted: (value: boolean) => void log.push(value ? "mute" : "unmute"),
    understand: async () => (hearing ? await hearing : said),
  }),
}));
mock.module("@/features/voice/service/speaker", () => ({
  createSpeaker: (lost: () => void) => {
    onLostAudio = lost;
    return {
      prepare() {},
      rest() {},
      rehearse: (sentence: string) => void rehearsed.push(sentence),
      forget() {},
      record: async () => {},
      isRecorded: (sentence: string) => recorded.includes(sentence),
      async speak(sentence: string, onStart: (spokenMs: number) => void) {
        onStart(1);
        spoken.push(sentence);
        if (holdSpeech) await new Promise<void>((r) => (releaseSentence = r));
      },
      stop() {
        log.push("stop sound");
        releaseSentence?.();
      },
    };
  },
}));
mock.module("@/features/voice/service/voice-models", () => ({
  async loadVoiceModels() {
    log.push("load");
    await new Promise<void>((resolve) => (finishLoading = resolve));
    log.push("loaded");
    return models;
  },
}));
mock.module("@/shared/ai/speech", () => ({
  cancelsEcho: () => false,
  holdSpeaking() {},
  resumeSpeaking() {},
  releaseSpeech: async () => void log.push("release"),
}));
mock.module("@/shared/ai/text-generation", () => ({
  voiceCacheId: (id: string) => `voice:${id}`,
  getTextEngine: () => ({
    getState: () => ({ modelId: "m", isGenerating: isChatAnswering }),
    prepareConversation: async () => void log.push("read conversation"),
    async generate(
      messages: typeof prompt,
      options: { abortSignal: AbortSignal; conversationId?: string },
    ) {
      prompt = messages;
      log.push("answer");
      asked = options;
      const index = stopped.push(false) - 1;
      options.abortSignal.addEventListener("abort", () => {
        stopped[index] = true;
      });
      await writing;
      return { success: true, data: { text: "Olá" } };
    },
  }),
}));

mock.module("@/shared/ai/tools", () => ({
  denyPendingConsents: () => log.push("deny"),
}));
mock.module("@/shared/documents", () => ({
  getDocument: (id: string) => ({ title: `Título ${id}` }),
}));
mock.module("@/features/chat/model/app-action", () => ({
  runAppAction: async (
    _messages: object[],
    _id: string,
    { onSearch }: { onSearch: () => void },
  ) => {
    if (isSearching) onSearch();
    return action;
  },
  isOnlyConversation: () => action === null,
  withLastMessage: (messages: object[], content: string) => [
    ...messages,
    { role: "user", content },
  ],
}));
mock.module("@/features/voice/service/keep-story", () => ({
  lastStory: () => story,
  keepStory: (...told: unknown[]) => {
    kept.push(told);
    return keptResult;
  },
}));

const { useLiveVoice } =
  await import("@/features/voice/view-model/use-live-voice");

const onEnd = () => void log.push("end");
const onSilence = () => void log.push("silence");
let voice: ReturnType<typeof useLiveVoice>;
function Screen() {
  voice = useLiveVoice({ conversationId: null, onEnd, onSilence });
  return null;
}
const wait = (ms = 5) => act(() => Bun.sleep(ms));

async function open() {
  let screen: { unmount: () => void };
  await act(async () => {
    screen = create(<Screen />);
    await Bun.sleep(5);
  });
  return screen!;
}

beforeEach(() => {
  log = [];
  topicsOn = false;
  opening = null;
  canStayAlive = false;
  isChatAnswering = false;
  models = { listening: "full" };
  saved = [];
  said = "Oi";
  spoken = [];
  kept = [];
  keptResult = { documentIds: ["d1"] };
  story = undefined;
  action = null;
  isSearching = false;
  recorded = [];
  rehearsed = [];
  stopped = [];
  writing = null;
  holdSpeech = false;
  releaseSentence = null;
});

describe("use-live-voice", () => {
  it("carrega a voz antes de ouvir", async () => {
    const screen = await open();
    expect(log).toEqual(["load"]);
    expect(voice.state).toBeNull();

    finishLoading();
    await wait();

    expect(log).toEqual(["load", "loaded", "read conversation", "listen"]);
    expect(voice.state).toMatchObject({ phase: "listening", notice: null });
    expect(isLive).toBe(true);
    act(() => screen.unmount());
  });

  it("para ao ir para segundo plano", async () => {
    const screen = await open();
    finishLoading();
    await wait();
    log = [];

    act(() => onAppState("background"));
    await wait();

    expect(log).toContain("close microphone");
    expect(log).toContain("stop sound");
    expect(voice.state?.phase).toBe("paused");
    act(() => screen.unmount());
  });

  it("continua em segundo plano com o aviso da chamada (VOZ-73)", async () => {
    canStayAlive = true;
    const screen = await open();
    act(() => onAppState("background"));
    finishLoading();
    await wait();
    act(() => onAppState("background"));
    await wait();
    expect(voice.state?.phase).toBe("listening");
    expect(log).not.toContain("close microphone");

    act(() => press!("pause"));
    await wait();
    expect(voice.state?.phase).toBe("paused");
    expect(log).toContain("close microphone");
    expect(log.at(-1)).toBe("notice paused true");
    act(() => press!("resume"));
    await wait();
    expect(voice.state?.phase).toBe("listening");
    expect(log.at(-1)).toBe("notice paused false");

    act(() => press!("end"));
    expect(log.at(-1)).toBe("end");
    act(() => screen.unmount());
    expect(log).toContain("remove notice");
  });

  it("tira o aviso da chamada quando falta um modelo", async () => {
    canStayAlive = true;
    models = { missing: "voice" };
    const screen = await open();
    finishLoading();
    await wait();
    expect(voice.blocker).toBe("voice");
    expect(log).toContain("remove notice");
    act(() => screen.unmount());
  });

  it("espera a resposta do chat", async () => {
    const screen = await open();
    finishLoading();
    await wait();
    isChatAnswering = true;
    heard!(new Int16Array(1));
    await wait(250);
    expect(voice.state?.phase).toBe("thinking");
    expect(log).not.toContain("answer");

    isChatAnswering = false;
    await wait(250);
    expect(log).toContain("answer");
    act(() => screen.unmount());
  });

  it("fala e mostra a ajuda sem chamar o modelo", async () => {
    said = "Não quero mais viver.";
    const screen = await open();
    finishLoading();
    await wait();
    heard!(new Int16Array(1));
    await wait(20);

    expect(log).not.toContain("answer");
    expect(voice.helpRisk).toBe("life");
    expect(voice.state?.reply).toContain("Ligue para o CVV, no 188");
    expect(spoken.join(" ")).toContain("cento e oitenta e oito");
    expect(saved.at(-1)).toMatchObject({
      role: "assistant",
      helpRisk: "life",
      content: voice.state!.reply,
    });

    // The next answers still come from the app, and the contacts stay
    said = "Eu não sei o que fazer.";
    heard!(new Int16Array(1));
    await wait(20);
    expect(log).not.toContain("answer");
    expect(voice.helpRisk).toBe("life");

    said = "Não é isso.";
    heard!(new Int16Array(1));
    await wait(20);
    expect(log).toContain("answer");
    expect(voice.helpRisk).toBeNull();
    act(() => screen.unmount());
  });

  /** From here on, the clock of the silence only runs when it is told to. */
  function inSilence(run: () => void) {
    jest.useFakeTimers();
    try {
      act(() => voice.touch());
      run();
    } finally {
      jest.useRealTimers();
    }
  }
  const pass = (seconds: number) =>
    act(() => void jest.advanceTimersByTime(seconds * 1_000));

  it("encerra em 40 s de silêncio, também no mudo e em pausa (DES-01, DES-05)", async () => {
    for (const leave of [
      () => {},
      () => voice.setMuted(true),
      () => voice.pause(),
    ]) {
      const screen = await start();
      act(leave);
      inSilence(() => {
        pass(29);
        expect(voice.endsIn).toBeNull();
        pass(6);
        expect(voice.endsIn).toBe(5);
        expect(log).not.toContain("silence");
        pass(5);
        expect(log).toContain("silence");
      });
      act(() => voice.setMuted(false));
      act(() => screen.unmount());
      log = [];
    }
  });

  it("os botões fora do app adiam o fim (DES-02)", async () => {
    canStayAlive = true;
    const screen = await start();
    inSilence(() => {
      pass(35);
      act(() => press!("pause"));
      expect(voice.endsIn).toBeNull();
      pass(35);
      act(() => press!("pause"));
      expect(voice.endsIn).toBeNull();
      expect(log).not.toContain("silence");
    });
    act(() => screen.unmount());
  });

  it("encerra fora da tela aos 40 s (DES-04)", async () => {
    canStayAlive = true;
    const screen = await start();
    act(() => onAppState("background"));
    inSilence(() => {
      pass(39);
      expect(log).not.toContain("silence");
      pass(1);
      expect(log).toContain("silence");
    });
    act(() => screen.unmount());
  });

  it("não encerra em 40 s com a ajuda na tela (DES-06)", async () => {
    const screen = await start();
    await talk("Não quero mais viver.");
    inSilence(() => {
      pass(179);
      expect(voice.endsIn).toBeNull();
      expect(voice.state?.phase).toBe("listening");
      pass(1);
      expect(voice.state?.phase).toBe("paused");
      pass(599);
      expect(log).not.toContain("silence");
      pass(1);
      expect(log).toContain("silence");
    });
    act(() => screen.unmount());
  });

  it("conta uma história sem limite de tamanho", async () => {
    said = "Conta uma história de um gato.";
    const screen = await open();
    finishLoading();
    await wait();
    heard!(new Int16Array(1));
    await wait(20);

    expect(asked).toMatchObject({ maxTokens: -1, isLongReply: true });
    expect(spoken).toEqual(["Olá"]);
    // Only the story stays in the conversation
    expect(saved.map(({ content }) => content)).toEqual([said, "Olá"]);
    expect(kept).toEqual([[said, "Olá", "a", undefined]]);
    expect(saved.at(-1)).toMatchObject({ documentIds: ["d1"] });
    act(() => screen.unmount());
  });

  async function talk(text: string) {
    said = text;
    heard!(new Int16Array(1));
    await wait(20);
  }
  async function start() {
    const screen = await open();
    finishLoading();
    await wait();
    return screen;
  }

  it("começa a responder na pausa, sem mostrar nem guardar", async () => {
    const screen = await start();
    act(() => ears.onPause!("Oi"));
    await wait(20);
    expect(log).toContain("answer");
    expect(rehearsed).toEqual(["Olá"]);
    expect(saved).toEqual([]);
    expect(spoken).toEqual([]);
    expect(voice.state?.reply).toBe("");

    log = [];
    await talk("Oi");
    // The answer of the pause is the one that is said
    expect(log).not.toContain("answer");
    expect(spoken).toEqual(["Olá"]);
    expect(saved.map(({ content }) => content)).toEqual(["Oi", "Olá"]);
    act(() => screen.unmount());
  });

  it("joga fora a resposta da pausa quando a pessoa continua", async () => {
    let finishWriting = () => {};
    writing = new Promise((resolve) => (finishWriting = resolve));
    const screen = await start();
    act(() => ears.onPause!("Hoje eu"));
    await wait();
    act(() => ears.onResume!());
    expect(stopped).toEqual([true]);
    finishWriting();
    writing = null;
    await talk("Hoje eu acordei cedo.");
    expect(stopped).toHaveLength(2);
    expect(prompt.at(-1)?.content).not.toBe("Hoje eu");
    expect(saved.map(({ content }) => content)).toEqual([
      "Hoje eu acordei cedo.",
      "Olá",
    ]);
    act(() => screen.unmount());
  });

  it("não adianta o que grava, executa ou pede ajuda", async () => {
    const screen = await start();
    act(() => ears.onPause!("Não quero mais viver."));
    act(() => ears.onPause!("Conta uma história de um gato."));
    action = { kind: "answer", text: "Anotado." };
    act(() => ears.onPause!("Anota que amanhã tem prova."));
    await wait(20);
    expect(log).not.toContain("answer");
    expect(saved).toEqual([]);
    act(() => screen.unmount());
  });

  it("não diz nada antes de uma resposta rápida (VOZ-70)", async () => {
    recorded = ["Estou pensando, um segundo…", "Estou trabalhando nisso…"];
    const screen = await start();
    await talk("Hoje foi um dia longo.");
    await talk("Conta uma história de um gato.");
    expect(spoken).toEqual(["Olá", "Olá"]);
    act(() => screen.unmount());
  });

  it("diz o que faz só quando a resposta demora (VOZ-70)", async () => {
    recorded = ["Estou pensando, um segundo…", "Estou trabalhando nisso…"];
    let finishWriting = () => {};
    const screen = await start();
    const askSlowly = async (text: string) => {
      spoken = [];
      writing = new Promise<void>((resolve) => (finishWriting = resolve));
      await talk(text);
      await wait(2_000);
      finishWriting();
      await wait(20);
      return spoken;
    };
    expect(await askSlowly("Hoje foi um dia longo.")).toEqual([
      "Estou pensando, um segundo…",
      "Olá",
    ]);
    expect(voice.state?.reply).toBe("Olá");
    expect(saved.at(-1)?.content).toBe("Olá");
    expect(await askSlowly("Conta uma história de um gato.")).toEqual([
      "Estou trabalhando nisso…",
      "Olá",
    ]);
    expect(await askSlowly("Obrigada!")).toEqual(["Olá"]);
    act(() => screen.unmount());
  }, 15_000);

  it("abre a pesquisa dizendo que vai procurar", async () => {
    recorded = ["Estou pesquisando isso…"];
    isSearching = true;
    action = { kind: "answer", text: "Achei três receitas." };
    const screen = await start();
    await talk("Pesquisa uma receita.");
    expect(spoken).toEqual(["Estou pesquisando isso…", "Achei três receitas."]);
    act(() => screen.unmount());
  });

  it("continua a história mesmo depois de outro assunto", async () => {
    const screen = await start();
    story = { id: "d1", text: "Era uma vez um gato." };
    await talk("Que bom que gostou!");
    expect(kept).toEqual([]);
    await talk("Continua a história.");
    expect(kept).toEqual([["Continua a história.", "Olá", "a", story]]);
    expect(prompt.at(-2)).toEqual({
      role: "assistant",
      content: "Era uma vez um gato.",
    });
    // Right after the story, one word is enough
    await talk("Continua.");
    expect(kept).toHaveLength(2);
    act(() => screen.unmount());
  });

  it("fala quando a história não pôde ser guardada", async () => {
    keptResult = { problem: "Não cabem mais documentos." };
    const screen = await start();
    await talk("Conta uma história de um gato.");
    expect(spoken.join(" ")).toContain("Não cabem mais documentos.");
    expect(saved.at(-1)?.content).toBe("Olá");
    act(() => screen.unmount());
  });

  it("o app executa o pedido e fala o que fez, sem o modelo", async () => {
    action = {
      kind: "answer",
      text: "Tenho 2 documentos guardados: “Título um” e “Título dois”.",
      documentIds: ["1", "2"],
    };
    const screen = await start();
    await talk("Quais documentos você tem?");
    expect(log).not.toContain("answer");
    expect(spoken.join(" ").match(/Título um/g)).toHaveLength(1);
    expect(saved.at(-1)).toMatchObject({ documentIds: ["1", "2"] });
    act(() => screen.unmount());
  });

  it("lê o documento enquanto escreve, e guarda no fim", async () => {
    const written: string[] = [];
    action = {
      kind: "ask_model",
      prompt: "Escreva o resumo.",
      onAnswer: (text: string) => {
        written.push(text);
        return ["d9"];
      },
    };
    const screen = await start();
    await talk("Crie um documento com o resumo da conversa.");
    expect(spoken).toEqual(["Olá"]);
    expect(written).toEqual(["Olá"]);
    expect(prompt.at(-1)?.content).toContain("Escreva o resumo.");
    expect(prompt[0].content).not.toContain("frases curtas");
    expect(saved.at(-1)).toMatchObject({ documentIds: ["d9"] });
    act(() => screen.unmount());
  });

  it("responde sobre um documento com o que está nele", async () => {
    action = {
      kind: "ask_model",
      prompt: "Documento: leite.",
      ending: () => "\n\n_Arquivo: lista.txt_",
    };
    const screen = await start();
    await talk("O que tem na lista?");
    expect(prompt.at(-1)?.content).toContain("Documento: leite.");
    expect(spoken).toEqual(["Olá"]);
    expect(saved.at(-1)?.content).toBe("Olá\n\n_Arquivo: lista.txt_");
    expect(asked.conversationId).toBe("voice:a");
    act(() => screen.unmount());
  });

  it("pausa a conversa quando outro app toma o áudio", async () => {
    holdSpeech = true;
    const screen = await start();
    await talk("Oi");
    expect(voice.state?.phase).toBe("speaking");
    act(() => onLostAudio());
    await wait();
    expect(voice.state?.phase).toBe("paused");
    expect(log).toContain("stop sound");
    act(() => screen.unmount());
  });

  it("cancela a fala antes de liberar os modelos ao sair", async () => {
    holdSpeech = true;
    const screen = await start();
    await talk("Oi");
    log = [];
    act(() => screen.unmount());
    await wait();
    expect(log.at(-1)).toBe("release");
    expect(log).toContain("stop sound");
  });

  it("cancela a transcrição antes de liberar os modelos ao sair", async () => {
    let finishHearing = (_: string) => {};
    hearing = new Promise((resolve) => (finishHearing = resolve));
    const screen = await start();
    await talk("Oi");
    expect(voice.state?.phase).toBe("transcribing");
    log = [];
    act(() => screen.unmount());
    finishHearing("Oi");
    await wait(20);
    expect(log.at(-1)).toBe("release");
    expect(log).toContain("stop sound");
    hearing = null;
  });

  it("cancela o trabalho antes de liberar os modelos ao sair", async () => {
    const screen = await open();
    finishLoading();
    await wait();
    log = [];
    act(() => screen.unmount());
    await wait();
    expect(log).toEqual(["close microphone", "stop sound", "release"]);
  });

  it("avisa que vai entender um pouco pior", async () => {
    models = { listening: "light" };
    const screen = await open();
    finishLoading();
    await wait();
    expect(voice.state?.notice).toBe(
      "Pouca memória livre. Posso entender um pouco pior.",
    );
    // Whisper is too slow for the live text
    expect(isLive).toBe(false);
    act(() => screen.unmount());
  });

  const OPENING = {
    kind: "moment",
    item: "Boa noite 0",
    text: "Boa noite. Que parte do dia ainda está na sua cabeça?",
  };

  it("abre com um assunto, e só guarda quando a pessoa responde (PRO-01, PRO-05, PRO-07)", async () => {
    topicsOn = true;
    opening = OPENING;
    const screen = await start();
    expect(spoken.join(" ")).toBe(OPENING.text);
    expect(log).toContain("remember Boa noite 0");
    expect(saved).toEqual([]);

    await talk("A reunião com a escola.");
    expect(saved.map(({ role, content }) => [role, content])).toEqual([
      ["assistant", OPENING.text],
      ["user", "A reunião com a escola."],
      ["assistant", "Olá"],
    ]);
    expect(saved.map(({ isProactive }) => !!isProactive)).toEqual([
      true,
      false,
      false,
    ]);
    // In the instructions, and not said twice
    expect(prompt[0].content).toContain(OPENING.text);
    expect(prompt.map(({ role }) => role)).toEqual(["system", "user"]);
    act(() => screen.unmount());
  });

  it("lê a conversa só depois da abertura, que assim sai na hora (PRO-01)", async () => {
    topicsOn = true;
    opening = OPENING;
    holdSpeech = true;
    const screen = await start();
    expect(voice.state?.phase).toBe("speaking");
    expect(log).not.toContain("read conversation");
    holdSpeech = false;
    releaseSentence!();
    await wait(20);
    expect(voice.state?.phase).toBe("listening");
    expect(log.filter((line) => line === "read conversation")).toHaveLength(1);
    act(() => screen.unmount());
  });

  /** Counts the pause of the person again, in a time that can be moved. */
  async function inPause(seconds: number) {
    inSilence(() => {
      act(() => voice.setMuted(true));
      act(() => voice.setMuted(false));
      pass(seconds);
    });
    await wait(20);
  }

  it("pergunta na pausa, guarda a pergunta e não a presença (PRO-11, PRO-12)", async () => {
    topicsOn = true;
    const screen = await start();
    await talk("Hoje foi um dia longo.");
    spoken = [];
    await inPause(9);
    expect(spoken).toEqual([]);
    await inPause(10);
    const question = spoken.join(" ");
    expect(question).toEndWith("?");
    expect(saved.at(-1)).toMatchObject({
      role: "assistant",
      content: question,
      isProactive: true,
    });
    const { length } = saved;
    await inPause(12);
    expect(spoken.join(" ")).not.toBe(question);
    expect(saved).toHaveLength(length);
    // Two without an answer are enough
    spoken = [];
    await inPause(30);
    expect(spoken).toEqual([]);
    act(() => screen.unmount());
  });

  it("não fala nas pausas com a opção desligada, no mudo ou com a ajuda (PRO-16, PRO-21)", async () => {
    const screen = await start();
    await talk("Hoje foi um dia longo.");
    spoken = [];
    await inPause(25);
    expect(spoken).toEqual([]);

    topicsOn = true;
    act(() => voice.setMuted(true));
    inSilence(() => pass(25));
    await wait();
    expect(spoken).toEqual([]);
    act(() => voice.setMuted(false));

    await talk("Não quero mais viver.");
    spoken = [];
    await inPause(25);
    expect(spoken).toEqual([]);
    act(() => screen.unmount());
  });

  it("só ouve quando a pessoa pede, e espera 3 min (PRO-15)", async () => {
    topicsOn = true;
    const screen = await start();
    await talk("Deixa eu pensar.");
    expect(spoken.join(" ")).toBe("Tudo bem. Fico só ouvindo.");
    expect(log).not.toContain("answer");
    spoken = [];
    await inPause(30);
    expect(spoken).toEqual([]);
    inSilence(() => {
      pass(169);
      expect(voice.endsIn).toBeNull();
      expect(log).not.toContain("silence");
      pass(11);
      expect(log).toContain("silence");
    });

    expect(log).not.toContain("answer");
    await talk("Pode falar.");
    expect(spoken.join(" ")).toContain("Volto a puxar assunto.");
    spoken = [];
    await inPause(10);
    expect(spoken).not.toEqual([]);
    // Now it only answers her
    await talk("Pode falar.");
    expect(log).toContain("answer");
    act(() => screen.unmount());
  });

  it("pede uma pergunta curta ao modelo, sem guardar o pedido (PRO-20)", async () => {
    topicsOn = true;
    const hint = "termine com uma pergunta curta";
    const screen = await start();
    const hinted: boolean[] = [];
    for (let i = 0; i < 3; i++) {
      await talk("Hoje foi um dia longo.");
      hinted.push(prompt.at(-1)!.content.includes(hint));
    }
    expect(hinted).toEqual([true, true, false]);
    await talk("Qual é a capital da França?");
    expect(prompt.at(-1)!.content).not.toContain(hint);
    expect(saved.some(({ content }) => content.includes(hint))).toBe(false);
    act(() => screen.unmount());
  });
});
