import { beforeEach, describe, expect, it, mock } from "bun:test";
import React from "react";
// @ts-expect-error react-test-renderer ships no types
import { act, create } from "react-test-renderer";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let blocker: string | null = null;
let loaded: object = { success: true };
let answer: () => Promise<string> = async () => "Comprar pão";
let cancels = 0;
let leave = () => {};

mock.module("react-native", () => ({
  AccessibilityInfo: { announceForAccessibility() {} },
  AppState: { addEventListener: () => ({ remove() {} }) },
}));
mock.module("expo-router", () => ({
  useFocusEffect: (effect: () => () => void) =>
    React.useEffect(() => {
      leave = effect();
      return leave;
    }, [effect]),
}));
mock.module("@/features/voice/service/microphone-access", () => ({
  askForMicrophone: async () => blocker,
  setRecordingMode: async () => {},
}));
let hear: (text: string) => void = () => {};
mock.module("@/features/voice/service/dictation", () => ({
  startDictation: async (onText: typeof hear) => {
    hear = onText;
    return {
      loaded: Promise.resolve(loaded),
      dictation: { finish: () => answer(), cancel: () => void cancels++ },
    };
  },
}));

const { useVoiceInput } =
  await import("@/features/chat/view-model/hooks/useVoiceInput");

let input: ReturnType<typeof useVoiceInput>;
let texts: string[] = [];
let screen: { unmount: () => void };
function Bar() {
  input = useVoiceInput({
    onTranscriptReady: (text) => texts.push(text),
    onNavigateToModelDownload() {},
  });
  return null;
}
const tap = () =>
  act(async () => {
    input.onTap();
    await Bun.sleep(2);
  });

beforeEach(async () => {
  blocker = null;
  loaded = { success: true };
  answer = async () => "Comprar pão";
  cancels = 0;
  texts = [];
  await act(async () => {
    screen = create(<Bar />);
  });
});

describe("useVoiceInput", () => {
  it("grava, transcreve e entrega o texto", async () => {
    await tap();
    expect(input.status).toBe("recording");
    act(() => hear("Comprar"));
    expect(input.partialTranscript).toBe("Comprar");
    expect(texts).toEqual([]);
    await tap();
    expect(texts).toEqual(["Comprar pão"]);
    expect(input).toMatchObject({ status: "idle", errorMessage: null });
    act(() => screen.unmount());
  });

  it("volta ao início quando nada foi entendido", async () => {
    answer = async () => "";
    await tap();
    await tap();
    expect(texts).toEqual([]);
    expect(input.status).toBe("idle");
    expect(input.errorMessage).toContain("Não entendi");
    act(() => screen.unmount());
  });

  it("explica quando a transcrição falha", async () => {
    answer = () => Promise.reject(new Error("broken"));
    await tap();
    await tap();
    expect(texts).toEqual([]);
    expect(input.status).toBe("idle");
    expect(input.errorMessage).toBe("Não consegui entender o áudio.");
    act(() => screen.unmount());
  });

  it("oferece o download quando não há modelo", async () => {
    loaded = { success: false, error: { code: "NOT_READY", message: "" } };
    await tap();
    expect(input).toMatchObject({ status: "idle", noModelPromptVisible: true });
    expect(cancels).toBe(1);
    act(() => screen.unmount());
  });

  it("explica quando o microfone foi negado", async () => {
    blocker = "microphone-blocked";
    await tap();
    expect(input.status).toBe("idle");
    expect(input.errorMessage).toContain("configurações");
    act(() => screen.unmount());
  });

  it("sair da tela descarta a gravação e o texto atrasado", async () => {
    await tap();
    act(() => leave());
    expect(cancels).toBe(1);
    expect(input.status).toBe("idle");

    let deliver = (_: string) => {};
    answer = () => new Promise((resolve) => (deliver = resolve));
    await tap();
    await tap();
    expect(input.status).toBe("processing");
    act(() => leave());
    await act(async () => deliver("tarde demais"));
    expect(texts).toEqual([]);
    act(() => screen.unmount());
  });
});
