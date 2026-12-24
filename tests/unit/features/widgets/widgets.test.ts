import {
  DAILY_QUESTIONS,
  questionForDate,
} from "@/features/widgets/daily-question";
import {
  QUESTION_WIDGET,
  VOICE_WIDGET,
  chatLinkFor,
  voiceLinkFor,
} from "@/features/widgets/widgets";
import { describe, expect, it } from "bun:test";
import appConfig from "../../../../app.json";

describe("questionForDate", () => {
  it("keeps the question for the whole day and changes it the next", () => {
    const morning = questionForDate(new Date(2026, 11, 24, 0, 1));
    const night = questionForDate(new Date(2026, 11, 24, 23, 59));
    const tomorrow = questionForDate(new Date(2026, 11, 25, 0, 1));
    expect(night).toBe(morning);
    expect(tomorrow).not.toBe(morning);
  });
});

describe("widget links", () => {
  it("carry the question back intact", () => {
    for (const question of DAILY_QUESTIONS) {
      for (const link of [voiceLinkFor(question), chatLinkFor(question)]) {
        const { searchParams } = new URL(link);
        expect(searchParams.get("pergunta")).toBe(question);
      }
    }
  });
});

describe("app.json", () => {
  it("declares the widgets that the app draws", () => {
    const plugin = appConfig.expo.plugins.find(
      (entry) => entry[0] === "react-native-android-widget",
    ) as unknown as [string, { widgets: { name: string }[] }];
    expect(plugin[1].widgets.map(({ name }) => name).sort()).toEqual(
      [VOICE_WIDGET, QUESTION_WIDGET].sort(),
    );
  });
});
