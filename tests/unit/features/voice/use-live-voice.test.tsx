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
const conversation = {
  create: () => "a",
  addMessage() {},
  getMessages: () => [],
};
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
    understand: async () => "Oi",
  }),
}));
mock.module("@/features/voice/service/speaker", () => ({
  createSpeaker: () => ({
    prepare() {},
    speak: async () => {},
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
    async generate() {
      log.push("answer");
      return { success: true, data: { text: "Olá" } };
    },
  }),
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
