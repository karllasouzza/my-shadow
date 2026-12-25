import { beforeEach, describe, expect, it, mock } from "bun:test";

let log: string[] = [];
let version = 34;
let isRefused = false;
let press: (pressed: { action: string }) => void = () => {};
let task: () => Promise<void> = async () => {};

mock.module("react-native", () => ({
  Platform: {
    OS: "android",
    get Version() {
      return version;
    },
  },
  PermissionsAndroid: {
    PERMISSIONS: { POST_NOTIFICATIONS: "notices" },
    request: async (name: string) => void log.push(`ask ${name}`),
  },
  Image: { resolveAssetSource: (id: number) => ({ uri: `picture_${id}` }) },
  AppRegistry: {
    registerHeadlessTask: (_: string, create: () => typeof task) => {
      task = create();
    },
  },
}));
mock.module("@/shared/profile", () => ({
  getCat: () => ({ the: "a Sombra", look: "preto" }),
}));
mock.module("@/components/cat/cat-images", () => ({
  CAT_IMAGES: { preto: { "portrait-calm": 7 } },
}));
mock.module("@/modules/voice-call", () => ({
  nativeVoiceCall: {
    start(title: string) {
      if (isRefused) throw new Error("not allowed");
      log.push(`start ${title}`);
    },
    setPaused: (value: boolean) => void log.push(`paused ${value}`),
    stop: () => void log.push("stop"),
    showWindow: (...shown: unknown[]) =>
      void log.push(`window ${shown.join()}`),
    hideWindow: () => void log.push("hide window"),
    addListener: (_: string, listener: typeof press) => {
      press = listener;
      return { remove: () => void log.push("remove") };
    },
  },
}));

const { keepCallAlive, registerLiveCall, setCallWindow } =
  await import("@/features/voice/service/live-call");

beforeEach(() => {
  log = [];
  version = 34;
  isRefused = false;
});

describe("live-call (VOZ-73)", () => {
  it("mantém a tarefa aberta até a conversa terminar", async () => {
    registerLiveCall();
    const pressed: string[] = [];
    const call = await keepCallAlive((action) => void pressed.push(action));
    expect(log).toEqual(["ask notices", "start Conversando com a Sombra"]);

    let isDone = false;
    const running = task().then(() => (isDone = true));
    await Bun.sleep(1);
    expect(isDone).toBe(false);
    press({ action: "pause" });
    expect(pressed).toEqual(["pause"]);

    call!.end();
    await running;
    expect(log.slice(2)).toEqual(["remove", "stop"]);
    // Android may start the task only after the end
    await task();
  });

  it("mostra o gato fora do app, e só o aviso no modo fone (VOZ-77, VOZ-78)", () => {
    setCallWindow({
      image: "portrait-calm",
      label: "Pensando",
      isPaused: false,
    });
    setCallWindow(null);
    expect(log).toEqual(["window picture_7,Pensando,false", "hide window"]);
  });

  it("não pede permissão de aviso antes do Android 13", async () => {
    version = 32;
    (await keepCallAlive(() => {}))!.end();
    expect(log).not.toContain("ask notices");
  });

  it("avisa quando o Android não deixa continuar fora da tela", async () => {
    isRefused = true;
    expect(await keepCallAlive(() => {})).toBeNull();
    expect(log).toContain("stop");
  });
});
