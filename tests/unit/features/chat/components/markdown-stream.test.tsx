/**
 * Each word of an answer must draw the text once. The library used to copy the
 * text to its state in an effect, which drew twice, and React closed the app
 * with "Maximum update depth exceeded" when the words came quickly.
 */
import { describe, expect, it, mock } from "bun:test";
import React, { Profiler } from "react";
// @ts-expect-error The package has no types.
import { act, create } from "react-test-renderer";

mock.module("react-native", () => ({
  ActivityIndicator: "ActivityIndicator",
  Image: "Image",
  Linking: {},
  Modal: "Modal",
  Platform: { OS: "android", select: (options: any) => options.android },
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  Text: "Text",
  View: "View",
  useWindowDimensions: () => ({ width: 390, height: 844 }),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const { MarkdownStream } = await import("react-native-markdown-stream");

/** Everything written on the screen, in order. */
function textOf(node: unknown): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textOf).join("");
  return textOf((node as { children?: unknown } | null)?.children ?? []);
}

describe("MarkdownStream", () => {
  it("desenha uma vez a cada palavra nova", () => {
    let draws = 0;
    const answer = (content: string) => (
      <Profiler id="answer" onRender={() => draws++}>
        <MarkdownStream content={content} />
      </Profiler>
    );

    let screen: any;
    act(() => {
      screen = create(answer("Era"));
    });
    draws = 0;
    act(() => screen.update(answer("Era uma vez")));

    expect(textOf(screen.toJSON())).toBe("Era uma vez");
    expect(draws).toBe(1);
  });
});
