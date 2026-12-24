import { observable } from "@legendapp/state";
import { beforeEach, describe, expect, it, mock } from "bun:test";
import React from "react";
// @ts-expect-error react-test-renderer ships no types
import { act, create } from "react-test-renderer";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let log: string[] = [];
let onAppState: (status: string) => void = () => {};
let isChatAnswering = false;
let heard: ((audio: Int16Array) => void) | null = null;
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
mock.module("expo-keep-awake", () => ({
  activateKeepAwakeAsync: async () => {},
  deactivateKeepAwake: async () => {},
}));
mock.module("@/database/chat", () => ({
  default: observable({ conversations: {} }),
}));
mock.module("@/features/chat/model/chat-message", () => ({
  createChatMessage: (role: string, content: string) => ({ role, content }),
}));
interface Saved {
  role: string;
  content: string;
  helpRisk?: string;
}
let saved: Saved[] = [];
const conversation = {
  create: () => "a",
  addMessage: (_: string, message: Saved) => void saved.push(message),
  getMessages: () => saved,
};
let said = "Oi";
let spoken: string[] = [];
let asked: { tools?: object[]; onToolCall?: Function } = {};
let offered: string[] = [];
let kept: unknown[] = [];
mock.module("@/features/chat/view-model/hooks/useConversation", () => ({
  useConversation: () => conversation,
}));
mock.module("@/shared/memory", () => ({
  recall: () => ({ messages: [], memoryIds: [] }),
}));
mock.module("@/features/voice/service/transcriber", () => ({
  transcribeTurn: async () => "Oi",
}));
mock.module("@/features/voice/service/microphone", () => ({
  createEars: () => ({
    listen: ({ signal }: { signal: AbortSignal }) => {
      log.push("listen");
      return new Promise((resolve) => {
        heard = resolve;
        signal.addEventListener("abort", () => {
          log.push("close microphone");
          resolve(null);
        });
      });
    },
    understand: async () => said,
  }),
}));
mock.module("@/features/voice/service/speaker", () => ({
  createSpeaker: () => ({
    prepare() {},
    speak: async (sentence: string) => void spoken.push(sentence),
    stop: () => log.push("stop sound"),
  }),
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
  releaseSpeech: async () => void log.push("release"),
}));
mock.module("@/shared/ai/text-generation", () => ({
  voiceCacheId: (id: string) => `voice:${id}`,
  getTextEngine: () => ({
    getState: () => ({ modelId: "m", isGenerating: isChatAnswering }),
    prepareConversation: async () => void log.push("read conversation"),
    async generate(_: unknown, options: object) {
      log.push("answer");
      asked = options;
      return { success: true, data: { text: "Olá" } };
    },
  }),
}));

mock.module("@/shared/documents", () => ({
  documentsChangedSince: () => kept.map((_, index) => `d${index + 1}`),
}));
mock.module("@/shared/ai/tools", () => ({
  DOCUMENT_TOOLS: ["write_document"],
}));
mock.module("@/features/chat/model/chat-tools", () => ({
  chatTools: () => offered.map((name) => ({ name })),
  runChatTool: async (...call: unknown[]) => call,
}));
mock.module("@/features/voice/service/keep-story", () => ({
  keepStory: (...story: unknown[]) => {
    kept.push(story);
  },
}));

const { useLiveVoice } =
  await import("@/features/voice/view-model/use-live-voice");

let voice: ReturnType<typeof useLiveVoice>;
function Screen() {
  voice = useLiveVoice({ conversationId: null });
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
  isChatAnswering = false;
  models = { listening: "full" };
  saved = [];
  said = "Oi";
  spoken = [];
  offered = ["web_search"];
  kept = [];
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

  it("conta uma história sem limite de tamanho", async () => {
    said = "Conta uma história de um gato.";
    const screen = await open();
    finishLoading();
    await wait();
    heard!(new Int16Array(1));
    await wait(20);

    expect(asked).toMatchObject({ maxTokens: -1, isLongReply: true });
    expect(spoken).toEqual([
      "Estou formulando a história primeiro. Já começo a contar.",
      "Olá",
    ]);
    // Only the story stays in the conversation
    expect(saved.map(({ content }) => content)).toEqual([said, "Olá"]);
    expect(kept).toEqual([[said, "Olá", "a", undefined]]);
    expect(saved.at(-1)).toMatchObject({ documentIds: ["d1"] });
    expect(asked.tools).toBeUndefined();
    act(() => screen.unmount());
  });

  it("só oferece as ferramentas de documentos", async () => {
    const screen = await open();
    finishLoading();
    await wait();
    heard!(new Int16Array(1));
    await wait(20);
    expect(asked.tools).toBeUndefined();
    expect(kept).toEqual([]);

    offered = ["web_search", "write_document"];
    heard!(new Int16Array(1));
    await wait(20);
    expect(asked.tools).toEqual([{ name: "write_document" }]);
    expect(await asked.onToolCall!("write_document", { title: "x" })).toEqual([
      "a",
      "write_document",
      { title: "x" },
    ]);
    act(() => screen.unmount());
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
    act(() => screen.unmount());
  });
});
