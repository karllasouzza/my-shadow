import { expect, it, mock } from "bun:test";
import { Profiler } from "react";
// @ts-expect-error: the project does not install its types
import { act, create } from "react-test-renderer";

mock.module("react-native", () => ({
  Platform: { OS: "android", select: () => undefined },
  StyleSheet: { create: (styles: object) => styles, hairlineWidth: 1 },
  ActivityIndicator: "ActivityIndicator",
  Image: "Image",
  Linking: {},
  Modal: "Modal",
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  Text: "Text",
  View: "View",
}));
const { MarkdownStream } = await import("react-native-markdown-stream");

it("desenha cada palavra nova de uma vez, sem uma segunda atualização", () => {
  let draws = 0;
  const answer = (content: string) => (
    <Profiler id="answer" onRender={() => (draws += 1)}>
      <MarkdownStream content={content} />
    </Profiler>
  );
  let screen!: { update: (e: object) => void; toJSON: () => object };
  act(() => {
    screen = create(answer("Era"));
  });
  draws = 0;
  // A second update for each word made React close the app in fast answers
  act(() => screen.update(answer("Era uma vez")));
  expect(draws).toBe(1);
  expect(JSON.stringify(screen.toJSON())).toContain("Era uma vez");
});
