import { describe, expect, it, mock } from "bun:test";

type Generation = {
  signal: AbortSignal;
  send: (token: string) => void;
  finish: (result: object) => void;
};
const generations: Generation[] = [];
let states: unknown[] = [];

mock.module("react", () => ({
  useCallback: (callback: unknown) => callback,
  useMemo: (create: () => unknown) => create(),
  useRef: (current: unknown) => ({ current }),
  useState: (initial: unknown) => {
    const index = states.push(initial) - 1;
    return [initial, (value: unknown) => (states[index] = value)];
  },
}));
mock.module("@/shared/ai/log", () => ({ aiInfo() {}, aiError() {} }));
mock.module("@/shared/random-id", () => ({
  generateUUID: () => String(generations.length + 1),
}));
mock.module("@/shared/ai/text-generation", () => ({
  getTextEngine: () => ({
    generate: (_: unknown, options: any) =>
      new Promise((finish) =>
        generations.push({
          signal: options.abortSignal,
          send: (token) => options.onEvent({ type: "text", token }),
          finish,
        }),
      ),
  }),
}));

const { useStreamingGeneration } =
  await import("@/features/chat/view-model/hooks/useStreamingGeneration");

describe("useStreamingGeneration", () => {
  it("não mistura a resposta cancelada com a seguinte", async () => {
    states = [];
    const stream = useStreamingGeneration();
    const errors: unknown[][] = [];
    const options = {
      conversationId: "a",
      modelId: "m",
      enableThinking: false,
      onError: (...error: unknown[]) => errors.push(error),
    };

    const first = stream.generate([], options);
    await Bun.sleep(1);
    generations[0].send("primeira");
    stream.cancel();
    const second = stream.generate([], options);
    await Bun.sleep(1);
    generations[1].send("segunda");
    generations[0].finish({ success: false, error: { code: "ABORTED" } });
    await first;

    expect(errors).toEqual([["ABORTED", "primeira", "", "1"]]);
    // The second answer stays on the screen and can still be cancelled
    expect(states[0]).toMatchObject({ id: "2", content: "segunda" });
    expect(states[1]).toBe(true);
    stream.cancel();
    expect(generations[1].signal.aborted).toBe(true);
    generations[1].finish({ success: false, error: { code: "ABORTED" } });
    await second;
    expect(errors[1]).toEqual(["ABORTED", "segunda", "", "2"]);
  });
});
