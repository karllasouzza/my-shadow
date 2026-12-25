import {
  TurnDetector,
  frameLevel,
  type TurnEvent,
} from "@/features/voice/model/turn-detector";
import { soundsFinished } from "@/features/voice/model/turn-end";
import { describe, expect, it } from "bun:test";

function feed(detector: TurnDetector, level: number, frames: number) {
  const events: TurnEvent[] = [];
  for (let i = 0; i < frames; i++) {
    const event = detector.push(level);
    if (event) events.push(event);
  }
  return events;
}

describe("TurnDetector", () => {
  it("finds the start and the end of a turn, across short pauses", () => {
    const detector = new TurnDetector();
    expect(feed(detector, 0.003, 10)).toEqual([]);
    expect(feed(detector, 0.1, 10)).toEqual(["speech-start"]);
    expect(feed(detector, 0.003, 8)).toEqual(["pause"]);
    expect(feed(detector, 0.1, 5)).toEqual(["resume"]);
    expect(feed(detector, 0.003, 12)).toEqual(["pause", "speech-end"]);
  });

  it("ignores a single click", () => {
    const detector = new TurnDetector();
    expect(feed(detector, 0.5, 1)).toEqual([]);
    expect(feed(detector, 0.003, 20)).toEqual([]);
  });

  it("gets used to a noisy room", () => {
    const detector = new TurnDetector();
    feed(detector, 0.02, 60);
    expect(feed(detector, 0.02, 100)).toEqual([]);
    expect(feed(detector, 0.12, 5)).toEqual(["speech-start"]);
    expect(feed(detector, 0.02, 12)).toEqual(["pause", "speech-end"]);
  });

  it("ends a turn before Whisper's limit of 30 seconds", () => {
    const detector = new TurnDetector();
    const events: TurnEvent[] = [];
    for (let i = 0; i < 290; i++) {
      events.push(...feed(detector, i % 5 === 0 ? 0.003 : 0.1, 1));
    }
    expect(events.slice(0, 2)).toEqual(["speech-start", "speech-end"]);
  });

  it("measures loudness from 0 to 1", () => {
    expect(frameLevel(new Int16Array(0))).toBe(0);
    expect(frameLevel(new Int16Array([16_384, -16_384]))).toBe(0.5);
  });
});

describe("turn-detector", () => {
  const QUIET = 0.003;
  const VOICE = 0.1;

  function speaking(roomNoise = QUIET) {
    const detector = new TurnDetector(roomNoise);
    feed(detector, VOICE, 10);
    return detector;
  }

  it("encerra em 700 ms quando a frase terminou", () => {
    const detector = speaking();
    expect(feed(detector, QUIET, 3)).toEqual(["pause"]);
    detector.finishSooner();
    expect(feed(detector, QUIET, 3)).toEqual([]);
    expect(feed(detector, QUIET, 1)).toEqual(["speech-end"]);
  });

  it("encerra logo quando a transcrição chega depois de 700 ms", () => {
    const detector = speaking();
    feed(detector, QUIET, 9);
    detector.finishSooner();
    expect(feed(detector, QUIET, 1)).toEqual(["speech-end"]);
  });

  it("espera 1.200 ms quando a frase não terminou", () => {
    const detector = speaking();
    expect(feed(detector, QUIET, 11)).toEqual(["pause"]);
    expect(feed(detector, QUIET, 1)).toEqual(["speech-end"]);
  });

  it("volta a esperar 1.200 ms se a pessoa continua a falar", () => {
    const detector = speaking();
    feed(detector, QUIET, 4);
    detector.finishSooner();
    expect(feed(detector, VOICE, 3)).toEqual(["resume"]);
    // Too late: it was about what came before
    detector.finishSooner();
    expect(feed(detector, QUIET, 11)).toEqual(["pause"]);
  });

  /** A fan: always there, never quite the same. */
  const fan = (i: number) => 0.02 * (1 + 0.25 * Math.sin(i * 1.7));

  it("ignora ruído constante", () => {
    const detector = new TurnDetector();
    for (let i = 0; i < 100; i++) expect(detector.push(fan(i))).toBeNull();
  });

  it("não abre um turno de novo com um ruído alto que não para", () => {
    const detector = new TurnDetector();
    const loud = (i: number) => 0.081 * (1 + 0.1 * Math.sin(i * 1.7));
    const events: TurnEvent[] = [];
    for (let i = 0; i < 100; i++) events.push(detector.push(loud(i)));
    expect(events.filter(Boolean)).toEqual(["speech-start", "noise"]);
    // A voice over it is still heard, also in the next turn
    expect(feed(detector, 0.2, 5)).toEqual(["speech-start"]);
    expect(feed(new TurnDetector(0.081), 0.081, 100)).toEqual([]);
  });

  it("descarta o ventilador ligado em uma sala quieta", () => {
    const detector = new TurnDetector(QUIET);
    feed(detector, QUIET, 30);
    const events: TurnEvent[] = [];
    for (let i = 0; i < 100; i++) events.push(detector.push(fan(i)));
    expect(events.filter(Boolean)).toEqual(["speech-start", "noise"]);
  });

  it("guarda o que foi dito antes de um ruído que não para", () => {
    const detector = new TurnDetector(QUIET);
    const events: TurnEvent[] = [];
    for (let i = 0; i < 20; i++) {
      events.push(detector.push(i % 4 === 0 ? QUIET : VOICE));
    }
    for (let i = 0; i < 40; i++) events.push(detector.push(0.09));
    expect(events.filter(Boolean)).toEqual(["speech-start", "speech-end"]);
  });

  it("não toma uma fala longa por ruído", () => {
    const detector = new TurnDetector(QUIET);
    const voice = (i: number) => 0.06 + 0.05 * Math.sin(i * 1.3);
    const events: TurnEvent[] = [];
    for (let i = 0; i < 100; i++) events.push(detector.push(voice(i)));
    expect(events).not.toContain("noise");
  });

  it("encerra a fala com ruído ao fundo", () => {
    const detector = new TurnDetector();
    for (let i = 0; i < 20; i++) detector.push(fan(i));
    expect(feed(detector, VOICE + 0.02, 20)).toEqual(["speech-start"]);
    let frames = 0;
    while (detector.push(fan(frames)) !== "speech-end") frames += 1;
    expect((frames + 1) * 100).toBeLessThanOrEqual(1_500);
  });

  it("encerra em 28 s", () => {
    const detector = new TurnDetector(QUIET);
    const events: [number, TurnEvent][] = [];
    for (let i = 1; i <= 280; i++) {
      // Short gaps, as in real speech, never long enough to be a pause
      const event = detector.push(i % 5 === 0 ? QUIET : VOICE);
      if (event) events.push([i, event]);
    }
    expect(events).toEqual([
      [2, "speech-start"],
      [280, "speech-end"],
    ]);
  });
});

describe("soundsFinished", () => {
  it.each([
    "Oi, tudo bem com você?",
    "Não consegui estudar.",
    "Que dia!",
    'Ela disse "vem."',
  ])("frase terminada: %s", (text) => {
    expect(soundsFinished(text)).toBe(true);
  });

  it.each([
    "",
    "...",
    "Acabei deixando...",
    "Eu queria…",
    "Falar do meu trabalho, porque.",
    "Eu fui para.",
    "Eu saí após.",
    "Aconteceu durante.",
    "Eu moro neste.",
    "Comprei um.",
    "Sem pontuação",
    "Primeiro,",
  ])("frase aberta: %s", (text) => {
    expect(soundsFinished(text)).toBe(false);
  });
});

it("ouve inteira uma voz baixa, como a da gravação sem eco", () => {
  const detector = new TurnDetector();
  const room = Array<number>(10).fill(0.0008);
  const voice = [
    0.011, 0.009, 0.0045, 0.013, 0.01, 0.0095, 0.0055, 0.008, 0.0035, 0.007,
    0.009, 0.0036, 0.008, 0.0045, 0.0085, 0.006,
  ];
  const events = [...room, ...voice].map((level) => detector.push(level));
  expect(events.indexOf("speech-start")).toBe(11);
  expect(events).not.toContain("speech-end");
});
