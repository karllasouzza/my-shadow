import type { Told } from "@/features/voice/model/live-voice-session";
import {
  ANY_TOPIC_QUESTIONS,
  PRESENCE,
} from "@/features/voice/model/proactive";
import { createNudges } from "@/features/voice/service/nudges";
import { afterEach, beforeEach, describe, expect, it, jest } from "bun:test";

let log: string[];
let asked: string[];
let hasTopic: boolean;
let canTalk: boolean;
let result: Told;
let nudges: ReturnType<typeof createNudges>;
const isQuestion = (text: string) => ANY_TOPIC_QUESTIONS.includes(text);

beforeEach(() => {
  jest.useFakeTimers();
  log = [];
  asked = [];
  hasTopic = true;
  canTalk = true;
  result = "said";
  nudges = createNudges({
    firstWaitMs: 10_000,
    canTalk: () => canTalk,
    hasTopic: () => hasTopic,
    rehearse: () => log.push("rehearse"),
    forget: () => log.push("forget"),
    tell: async (phrase, onStart) => {
      log.push(isQuestion(phrase) ? "question" : "presence");
      nudges.follow(false);
      if (result !== "failed") onStart();
      nudges.follow(true);
      return result;
    },
    onAsked: (phrase) => asked.push(phrase),
    onResult: (value) => log.push(value),
  });
});
afterEach(() => {
  nudges.stop();
  jest.useRealTimers();
});

async function pass(seconds: number) {
  for (let i = 0; i < seconds * 10; i++) {
    jest.advanceTimersByTime(100);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  }
}

describe("nudges", () => {
  it("prepara aos 3 s, pergunta aos 10 e fica presente 12 depois (PRO-11, PRO-12)", async () => {
    nudges.follow(true);
    await pass(2.9);
    expect(log).toEqual([]);
    await pass(0.1);
    expect(log).toEqual(["rehearse"]);
    await pass(6.9);
    expect(log).toEqual(["rehearse"]);
    await pass(0.1);
    expect(log).toEqual(["rehearse", "question"]);
    expect(asked).toHaveLength(1);
    await pass(11.9);
    expect(log.at(-1)).toBe("rehearse");
    await pass(0.1);
    expect(log.at(-1)).toBe("presence");
    // The presence is not part of the conversation
    expect(asked).toHaveLength(1);
    const { length } = log;
    await pass(120);
    expect(log).toHaveLength(length);
  });

  it("joga tudo fora quando a pessoa fala antes, e conta de novo depois (PRO-10, PRO-11)", async () => {
    nudges.follow(true);
    await pass(9);
    nudges.follow(false);
    expect(log).toEqual(["rehearse", "forget"]);
    await pass(5);
    nudges.follow(true);
    await pass(9.9);
    expect(log.filter((line) => line === "question")).toEqual([]);
    expect(asked).toEqual([]);
    await pass(0.1);
    expect(log.at(-1)).toBe("question");
  });

  it("não fala no mudo, com ajuda ou na contagem (PRO-16)", async () => {
    canTalk = false;
    nudges.follow(true);
    await pass(30);
    expect(log).toEqual([]);
    nudges.follow(false);
    nudges.follow(true);
    canTalk = true;
    await pass(5);
    canTalk = false;
    await pass(10);
    expect(log).toEqual(["rehearse"]);
  });

  it("para depois de duas falas, mesmo sem som nenhum (PRO-13)", async () => {
    result = "failed";
    nudges.follow(true);
    await pass(200);
    expect(log.filter((line) => line !== "rehearse")).toEqual([
      "question",
      "presence",
    ]);
    expect(asked).toEqual([]);
  });

  it("conta as respondidas, ignoradas e cortadas (PRO-14, PRO-22)", async () => {
    const talk = () => {
      nudges.follow(false);
      nudges.answered();
      nudges.follow(true);
    };
    nudges.follow(true);
    await pass(12);
    talk();
    expect(log.at(-1)).toBe("answered");
    await pass(40);
    talk();
    expect(log.at(-1)).toBe("ignored");
    result = "cut";
    await pass(19.9);
    expect(log.at(-1)).toBe("rehearse");
    await pass(0.2);
    expect(log.at(-1)).toBe("cut");
  });

  it("depois da abertura, só diz que está presente (PRO-13)", async () => {
    nudges.opened();
    nudges.follow(true);
    await pass(10);
    expect(log).toEqual(["rehearse", "presence"]);
    expect(PRESENCE).toHaveLength(3);
  });
});
