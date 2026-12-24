import { describe, expect, it, mock } from "bun:test";

let listener: (state: string) => void = () => {};
let removed = false;
let saves = 0;
let cleanup: () => void = () => {};

mock.module("react", () => ({
  useEffect: (effect: () => () => void) => (cleanup = effect()),
}));
mock.module("react-native", () => ({
  AppState: {
    addEventListener: (_: string, callback: typeof listener) => {
      listener = callback;
      return { remove: () => (removed = true) };
    },
  },
}));
mock.module("@/shared/ai/text-generation", () => ({
  getTextEngine: () => ({ persistCache: async () => void saves++ }),
}));

const { useCachePersistence } =
  await import("@/features/chat/view-model/hooks/useCachePersistence");

describe("useCachePersistence", () => {
  it("grava em segundo plano", () => {
    useCachePersistence();
    listener("inactive");
    listener("active");
    expect(saves).toBe(0);
    listener("background");
    expect(saves).toBe(1);

    cleanup();
    expect(removed).toBe(true);
  });
});
