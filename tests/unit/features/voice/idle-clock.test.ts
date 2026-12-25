import { IdleClock } from "@/features/voice/model/idle-clock";
import { afterEach, beforeEach, describe, expect, it, jest } from "bun:test";

let log: string[];
let counts: (number | null)[];
let hasHelp: boolean;
let isQuiet: boolean;
let clock: IdleClock;
const seconds = (count: number) => jest.advanceTimersByTime(count * 1_000);

beforeEach(() => {
  jest.useFakeTimers();
  log = [];
  counts = [];
  hasHelp = false;
  isQuiet = false;
  clock = new IdleClock({
    hasHelp: () => hasHelp,
    isQuiet: () => isQuiet,
    onCountdown: (left) => counts.push(left),
    onPause: () => {
      log.push("pause");
      clock.follow("paused");
    },
    onEnd: () => log.push("end"),
  });
});
afterEach(() => {
  clock.stop();
  jest.useRealTimers();
});

describe("idle-clock", () => {
  it("encerra depois de 40 s sem nada acontecer (DES-01)", () => {
    clock.follow("listening");
    seconds(39.9);
    expect(log).toEqual([]);
    seconds(0.1);
    expect(log).toEqual(["end"]);
    seconds(600);
    expect(log).toEqual(["end"]);
  });

  it("nunca encerra durante uma ação, e recomeça do zero depois dela (DES-01, DES-02)", () => {
    for (const phase of ["thinking", "speaking"] as const) {
      clock.follow("listening");
      clock.restart();
      seconds(35);
      clock.follow(phase);
      expect(counts.at(-1)).toBeNull();
      seconds(900);
      clock.follow("listening");
      seconds(39);
      expect(log).toEqual([]);
    }
    seconds(1);
    expect(log).toEqual(["end"]);
  });

  it("espera conferir um barulho e continua de onde estava (DES-02)", () => {
    clock.follow("listening");
    seconds(35);
    clock.follow("hearing");
    seconds(20);
    clock.follow("transcribing");
    seconds(20);
    expect(log).toEqual([]);
    clock.follow("listening");
    seconds(4.9);
    expect(log).toEqual([]);
    seconds(0.1);
    expect(log).toEqual(["end"]);
  });

  it("recomeça com um toque, também na contagem (DES-02, DES-03)", () => {
    clock.follow("listening");
    seconds(35);
    clock.restart();
    expect(counts.at(-1)).toBeNull();
    seconds(39);
    expect(log).toEqual([]);
    // Nothing to count before the conversation begins
    clock.stop();
    clock.restart();
    seconds(100);
    expect(log).toEqual([]);
  });

  it("conta de 10 a 0 nos últimos 10 s (DES-03)", () => {
    clock.follow("listening");
    seconds(29.9);
    expect(counts).toEqual([]);
    seconds(10.1);
    expect(counts).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it("vale também em pausa, pela hora do sistema (DES-05)", () => {
    clock.follow("listening");
    seconds(30);
    clock.follow("paused");
    seconds(39);
    expect(log).toEqual([]);
    // The timers stopped, as with the phone asleep
    jest.setSystemTime(Date.now() + 5_000);
    seconds(1);
    expect(log).toEqual(["end"]);
  });

  it("com ajuda na tela, pausa em 3 min e encerra em 10 (DES-06)", () => {
    hasHelp = true;
    clock.follow("listening");
    seconds(179);
    expect(log).toEqual([]);
    expect(counts).toEqual([]);
    seconds(1);
    expect(log).toEqual(["pause"]);
    seconds(599);
    expect(log).toEqual(["pause"]);
    seconds(1);
    expect(log).toEqual(["pause", "end"]);
  });

  it("continuar depois de uma pausa recomeça o tempo (DES-02)", () => {
    clock.follow("paused");
    seconds(35);
    clock.follow("listening");
    seconds(39);
    expect(log).toEqual([]);
    seconds(1);
    expect(log).toEqual(["end"]);

    log = [];
    hasHelp = true;
    clock.follow("paused");
    seconds(300);
    clock.follow("listening");
    seconds(179);
    expect(log).toEqual([]);
  });

  it("espera 3 min quando a pessoa pede só para ouvir (PRO-15)", () => {
    isQuiet = true;
    clock.follow("listening");
    seconds(179);
    expect(log).toEqual([]);
    seconds(1);
    expect(log).toEqual(["end"]);
  });
});
