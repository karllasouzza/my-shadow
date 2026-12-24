import {
  SamplePlayer,
  type SampleState,
  type VoiceId,
} from "@/features/voice/model/sample-player";
import {
  MACHINE_VOICE_NOTICE,
  VOICE_CREDITS,
  VOICE_RULES,
} from "@/features/voice/model/voice-credits";
import { describe, expect, it } from "bun:test";

function setup() {
  const states: SampleState[] = [];
  const played: VoiceId[] = [];
  let stops = 0;
  let current: { end: () => void; fail: () => void } | null = null;
  const player = new SamplePlayer({
    play: (voice) => {
      played.push(voice);
      return new Promise((resolve, reject) => {
        current = { end: resolve, fail: () => reject(new Error()) };
      });
    },
    stop: () => {
      stops += 1;
      current?.end();
    },
    onChange: (state) => states.push(state),
  });
  return {
    player,
    states,
    played,
    stops: () => stops,
    sample: () => current!,
  };
}

describe("voice-settings", () => {
  it("plays a sample of the voice until it ends", async () => {
    const { player, states, played, sample } = setup();
    const done = player.toggle("feminina");
    expect(states.at(-1)?.playing).toBe("feminina");
    sample().end();
    await done;
    expect(played).toEqual(["feminina"]);
    expect(states.at(-1)).toEqual({ playing: null, hasFailed: false });
  });

  it("stops the sample on a second tap", async () => {
    const { player, states, played, stops } = setup();
    const done = player.toggle("feminina");
    await player.toggle("feminina");
    await done;
    expect(played).toEqual(["feminina"]);
    expect(stops()).toBe(1);
    expect(states.at(-1)?.playing).toBeNull();
  });

  it("changes to the other voice without losing track of it", async () => {
    const { player, states, sample } = setup();
    const first = player.toggle("feminina");
    const second = player.toggle("masculina");
    await first;
    expect(states.at(-1)?.playing).toBe("masculina");
    sample().end();
    await second;
    expect(states.at(-1)?.playing).toBeNull();
  });

  it("says when a sample made no sound", async () => {
    const { player, states, sample } = setup();
    const done = player.toggle("masculina");
    sample().fail();
    await done;
    expect(states.at(-1)).toEqual({ playing: null, hasFailed: true });
  });

  it("credits the models with their licenses and the rules of use", () => {
    expect(VOICE_CREDITS.map(({ name }) => name)).toEqual([
      "Supertonic 3",
      "Parakeet TDT 0.6B v3",
      "FastConformer Hybrid Large PC (português)",
    ]);
    for (const credit of VOICE_CREDITS) {
      expect(credit.author).not.toBe("");
      expect(credit.licenseUrl).toStartWith("https://");
    }
  });

  it("passes on what the voice license asks for", () => {
    const [voice] = VOICE_CREDITS;
    expect(voice.licenseText).toStartWith("BigScience Open RAIL-M License");
    expect(voice.licenseText).toContain("Attachment A");
    expect(voice.changes).toContain("modificados");
    expect(MACHINE_VOICE_NOTICE).toContain("gerada por computador");

    const restrictions = voice
      .licenseText!.split("You agree not to use the Model")[1]
      .match(/^\([a-z]\)/gm);
    expect(VOICE_RULES).toHaveLength(restrictions!.length);
  });
});
