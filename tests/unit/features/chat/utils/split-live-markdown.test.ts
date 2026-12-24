import { splitLiveMarkdown } from "@/features/chat/utils/split-live-markdown";
import { describe, expect, it } from "bun:test";

describe("splitLiveMarkdown", () => {
  it("keeps a single paragraph as the live block", () => {
    expect(splitLiveMarkdown("Olá, **mun")).toEqual({
      done: "",
      live: "Olá, **mun",
    });
  });

  it("closes a block at each empty line", () => {
    expect(splitLiveMarkdown("# Um\n\nDois\n\n- tr")).toEqual({
      done: "# Um\n\nDois\n\n",
      live: "- tr",
    });
  });

  it("does not cut a list or a table that is still growing", () => {
    const table = "| a | b |\n| - | - |\n| 1 |";
    expect(splitLiveMarkdown(table)).toEqual({ done: "", live: table });
  });

  it("keeps empty lines inside code in the same block", () => {
    const code = "```js\nconst a = 1;\n\nconst b";
    expect(splitLiveMarkdown(`Veja:\n\n${code}`)).toEqual({
      done: "Veja:\n\n",
      live: code,
    });
  });

  it("never loses or repeats text, at any point of the answer", () => {
    const answer = "Oi\n\n```\na\n\nb\n```\n\n1. um\n2. dois\n\nfim\n";
    for (let size = 0; size <= answer.length; size++) {
      const { done, live } = splitLiveMarkdown(answer.slice(0, size));
      expect(done + live).toBe(answer.slice(0, size));
    }
  });
});
