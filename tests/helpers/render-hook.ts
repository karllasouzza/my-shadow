import { act, createElement, type ReactElement } from "react";
import { settle } from "./native";

interface Renderer {
  unmount: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { create } = require("react-test-renderer") as {
  create: (element: ReactElement) => Renderer;
};

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Roda um hook sem renderizar componentes nativos. O `renderHook` da
 * @testing-library/react-native exige o react-native real.
 */
export async function renderHook<T>(useHook: () => T) {
  const result = {} as { current: T };
  function Probe() {
    result.current = useHook();
    return null;
  }

  let renderer!: Renderer;
  await act(async () => {
    renderer = create(createElement(Probe));
    await settle();
  });

  return {
    result,
    run: (action: () => unknown) =>
      act(async () => {
        await action();
        await settle();
      }),
    unmount: () => act(async () => renderer.unmount()),
  };
}
