import { observable } from "@legendapp/state";
import { describe, expect, it, mock } from "bun:test";

const saved$ = observable<{
  voice?: string;
  bringsUpTopics?: boolean;
}>({});
mock.module("@/database/user-preferences/state", () => ({ default: saved$ }));

const { bringsUpTopics, getVoice, setBringsUpTopics, setVoice, speakerOf } =
  await import("@/features/voice/service/voice-choice");

describe("speech", () => {
  it("usa e guarda a voz escolhida", () => {
    expect(getVoice()).toBe("feminina");
    expect(speakerOf(getVoice())).toBe(0);

    setVoice("masculina");

    expect(saved$.voice.peek()).toBe("masculina");
    expect(speakerOf(getVoice())).toBe(5);
  });

  it("puxa assunto até a pessoa desligar (PRO-19)", () => {
    expect(bringsUpTopics()).toBe(true);
    setBringsUpTopics(false);
    expect(bringsUpTopics()).toBe(false);
  });
});
