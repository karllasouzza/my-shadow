import data from "@/features/licenses/model/licenses.json";
import { describe, expect, it } from "bun:test";

describe("licenses", () => {
  it("has the full text of every font and library", () => {
    for (const { name, text } of [...data.fonts, ...data.libraries]) {
      expect(data.texts[text]?.length, name).toBeGreaterThan(200);
    }
  });

  it("only has licenses that allow a paid app without opening its code", () => {
    const allowed =
      /^(MIT|ISC|BSD-[23]-Clause|Apache-2\.0|MIT AND Apache-2\.0)$/;
    const others = data.libraries.filter(
      ({ license }) => !allowed.test(license),
    );
    expect(others).toEqual([]);
  });

  it("includes the fonts of the app and the AI engines", () => {
    expect(data.fonts.map(({ name }) => name)).toContain("Gabarito");
    const names = data.libraries.map(({ name }) => name);
    for (const name of [
      "llama.rn",
      "whisper.rn",
      "sherpa-onnx",
      "ONNX Runtime",
      "three",
    ]) {
      expect(names).toContain(name);
    }
  });
});
