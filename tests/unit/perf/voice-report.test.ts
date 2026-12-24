import { describe, expect, it } from "bun:test";
import {
  evaluateVoice,
  voiceReport,
  wordErrors,
} from "../../../scripts/perf/voice-report.mjs";

const event = (name: string, value: object, pssMb = 2000) => ({
  event: "check",
  name,
  value,
  pssMb,
  temperature: 35,
});
const turn = (scenario: string, values: object = {}) =>
  event(`turno: ${scenario}`, {
    firstSoundMs: 4000,
    promptTokens: 60,
    newTokens: 20,
    ...values,
  });

const goodEvents = () => [
  event("transcrição a.wav", { ms: 900, text: "Oi, tudo bem?" }),
  ...[1, 2, 3].flatMap(() => [
    turn("conversa nova"),
    turn("turno seguinte"),
    turn("conversa longa"),
  ]),
  ...Array.from({ length: 20 }, (_, i) =>
    event(`vinte turnos: ${i + 1}`, {}, 2000 + i),
  ),
];
const reference = { said: { "a.wav": "Oi, tudo bem?" }, whisperBaseErrors: 3 };
const failures = (events: object[]) =>
  evaluateVoice(voiceReport(events, reference))
    .filter(({ ok }) => !ok)
    .map(({ name }) => name);

describe("voice report", () => {
  it("counts the words that were heard wrong", () => {
    expect(wordErrors("Oi, tudo bem?", "oi tudo bem")).toBe(0);
    expect(wordErrors("Hoje acordei cedo", "Eu já acordei cedo")).toBe(2);
    expect(wordErrors("Hoje acordei cedo", "Hoje cedo")).toBe(1);
  });

  it("never keeps what was said", () => {
    const report = voiceReport(goodEvents(), reference);
    expect(JSON.stringify(report)).not.toContain("tudo bem");
    expect(report.errors).toBe(0);
  });

  it("accepts a good measurement", () => {
    expect(failures(goodEvents())).toEqual([]);
  });

  it("catches each missed goal", () => {
    const slow = goodEvents();
    slow.push(
      ...[1, 2, 3, 4].map(() => turn("conversa longa", { firstSoundMs: 5001 })),
    );
    expect(failures(slow)).toEqual(["começa a falar em até 5 s"]);

    const reread = [
      ...goodEvents(),
      turn("turno seguinte", { promptTokens: 85 }),
    ];
    expect(failures(reread)).toEqual(["turno por voz avalia só o que é novo"]);

    const heavy = [...goodEvents(), event("fechar", {}, 2301)];
    expect(failures(heavy)).toEqual(["usa até 2.300 MB com os três modelos"]);

    const leaking = goodEvents().map((e) =>
      e.name === "vinte turnos: 20" ? { ...e, pssMb: 2055 } : e,
    );
    expect(failures(leaking)).toEqual(["não acumula memória em 20 turnos"]);

    const wrong = goodEvents();
    wrong[0] = event("transcrição a.wav", {
      ms: 2001,
      text: "um dois três quatro",
    });
    expect(failures(wrong)).toEqual([
      "entende melhor que o Whisper Base",
      "transcreve em até 2 s",
    ]);
  });
});
