import { beforeEach, describe, expect, it, mock } from "bun:test";

const settle = () => new Promise((resolve) => setTimeout(resolve, 1));

interface Job {
  sentence: string;
  speaker: number;
  done: (sound: number | null) => void;
  fail: (error: Error) => void;
}
let jobs: Job[] = [];
let playing: { sound: number; end: (result: object) => void }[] = [];
let stops = 0;
const ENDED = { startMs: 40, lostAudio: false };

mock.module("@/features/voice/service/voice-choice", () => ({
  getVoice: () => "masculina",
  speakerOf: () => 5,
}));
mock.module("@/shared/ai/speech", () => ({
  synthesize: (sentence: string, speaker: number) =>
    new Promise((done, fail) => jobs.push({ sentence, speaker, done, fail })),
  play: (sound: number) => new Promise((end) => playing.push({ sound, end })),
  stopSpeaking() {
    stops += 1;
    playing.at(-1)?.end({ startMs: 40, lostAudio: false });
  },
}));

const { createSpeaker } = await import("@/features/voice/service/speaker");

const asked = () => jobs.map(({ sentence }) => sentence);

beforeEach(() => {
  jobs = [];
  playing = [];
  stops = 0;
});

describe("speaker", () => {
  it("gera a próxima frase enquanto a atual toca", async () => {
    const speaker = createSpeaker(() => {});
    ["um", "dois", "três"].forEach(speaker.prepare);
    const first = speaker.speak("um");
    // Never more than one ahead
    expect(asked()).toEqual(["um", "dois"]);
    expect(jobs[0].speaker).toBe(5);
    jobs[0].done(1);
    await settle();
    expect(playing.map(({ sound }) => sound)).toEqual([1]);

    jobs[1].done(2);
    playing[0].end(ENDED);
    await first;
    void speaker.speak("dois");
    await settle();
    expect(playing.at(-1)?.sound).toBe(2);
    expect(asked()).toEqual(["um", "dois", "três"]);
  });

  it("mantém a ordem quando a segunda fica pronta antes", async () => {
    const speaker = createSpeaker(() => {});
    ["um", "dois"].forEach(speaker.prepare);
    const both = speaker.speak("um").then(() => speaker.speak("dois"));
    jobs[1].done(2);
    await settle();
    expect(playing).toEqual([]);
    jobs[0].done(1);
    await settle();
    playing[0].end(ENDED);
    await settle();
    playing[1].end(ENDED);
    await both;
    expect(playing.map(({ sound }) => sound)).toEqual([1, 2]);
  });

  it("interromper para o som e descarta o resto", async () => {
    const speaker = createSpeaker(() => {});
    ["um", "dois", "três"].forEach(speaker.prepare);
    const first = speaker.speak("um");
    jobs[0].done(1);
    await settle();

    speaker.stop();
    await first;
    expect(stops).toBe(1);
    expect(asked()).toEqual(["um", "dois"]);

    speaker.prepare("nova");
    expect(asked().at(-1)).toBe("nova");
  });

  it("interromper antes do som não é uma falha", async () => {
    const speaker = createSpeaker(() => {});
    const speech = speaker.speak("um");
    speaker.stop();
    jobs[0].done(null);
    await speech;
    expect(playing).toEqual([]);
  });

  it("pausa quando outro app toma o áudio", async () => {
    let lost = 0;
    const speaker = createSpeaker(() => (lost += 1));
    const speech = speaker.speak("um");
    jobs[0].done(1);
    await settle();
    playing[0].end({ startMs: 40, lostAudio: true });
    await speech;
    expect(lost).toBe(1);
  });

  it("rejeita quando a frase não vira som", async () => {
    const speaker = createSpeaker(() => {});
    const broken = speaker.speak("um");
    jobs[0].fail(new Error("broken"));
    expect(broken).rejects.toThrow();

    const mute = speaker.speak("dois");
    jobs[1].done(2);
    await settle();
    playing[0].end({ startMs: null, lostAudio: false });
    expect(mute).rejects.toThrow();
  });
});
