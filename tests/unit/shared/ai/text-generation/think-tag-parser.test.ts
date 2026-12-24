import { ThinkTagParser } from "@/shared/ai/text-generation/think-tag-parser";
import { describe, expect, it } from "bun:test";

function run(tokens: string[]) {
  const parser = new ThinkTagParser();
  const out = { token: "", reasoning: "" };
  for (const part of [...tokens.map((t) => parser.parse(t)), parser.flush()]) {
    out.token += part.token;
    out.reasoning += part.reasoning;
  }
  return out;
}

describe("ThinkTagParser", () => {
  const text = "Oi <think>pensando < muito</think>resposta";
  const expected = { token: "Oi resposta", reasoning: "pensando < muito" };

  it("splits the text the same way wherever the tokens break", () => {
    for (let size = 1; size <= text.length; size++) {
      const tokens = text.match(new RegExp(`.{1,${size}}`, "g"))!;
      expect(run(tokens)).toEqual(expected);
    }
  });

  it("keeps a short answer and a trailing partial tag", () => {
    expect(run(["Sim"])).toEqual({ token: "Sim", reasoning: "" });
    expect(run(["a <th"])).toEqual({ token: "a <th", reasoning: "" });
  });

  it("emits text right away when it can't be a tag", () => {
    expect(new ThinkTagParser().parse("Oi").token).toBe("Oi");
  });
});
