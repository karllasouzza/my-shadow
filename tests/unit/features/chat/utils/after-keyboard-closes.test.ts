import { afterEach, describe, expect, mock, test } from "bun:test";

let isVisible = false;
let dismiss = () => Promise.resolve();

mock.module("react-native-keyboard-controller", () => ({
  KeyboardController: {
    isVisible: () => isVisible,
    dismiss: () => dismiss(),
  },
}));

const { afterKeyboardCloses } =
  await import("@/features/chat/utils/after-keyboard-closes");

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("afterKeyboardCloses", () => {
  afterEach(() => {
    isVisible = false;
    dismiss = () => Promise.resolve();
  });

  test("runs at once with the keyboard closed", () => {
    const action = mock(() => {});
    afterKeyboardCloses(action);
    expect(action).toHaveBeenCalledTimes(1);
  });

  test("waits for the keyboard to close", async () => {
    isVisible = true;
    const action = mock(() => {});
    afterKeyboardCloses(action);
    expect(action).not.toHaveBeenCalled();
    await wait(0);
    expect(action).toHaveBeenCalledTimes(1);
  });

  test("runs once even if the phone never says the keyboard closed", async () => {
    isVisible = true;
    dismiss = () => new Promise(() => {});
    const action = mock(() => {});
    afterKeyboardCloses(action);
    await wait(600);
    expect(action).toHaveBeenCalledTimes(1);
  });
});
