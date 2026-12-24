import {
  TurnDetector,
  frameLevel,
  type TurnEvent,
} from "@/features/voice/model/turn-detector";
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
    expect(feed(detector, 0.003, 8)).toEqual([]);
    expect(feed(detector, 0.1, 5)).toEqual([]);
    expect(feed(detector, 0.003, 12)).toEqual(["speech-end"]);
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
    expect(feed(detector, 0.02, 12)).toEqual(["speech-end"]);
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
