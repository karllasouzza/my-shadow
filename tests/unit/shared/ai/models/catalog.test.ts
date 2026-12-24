import { findModelById, getOfferedModels } from "@/shared/ai/models/catalog";
import { describe, expect, it } from "bun:test";

const RESEARCH_ONLY = ["sabia-7b", "qwen2.5-3b-instruct"];
const ids = (downloaded: string[]) =>
  getOfferedModels(downloaded).map(({ id }) => id);

describe("catalog", () => {
  it("não oferece modelos que proíbem uso comercial", () => {
    expect(ids([])).toContain("qwen3-0.6b");
    for (const id of RESEARCH_ONLY) expect(ids([])).not.toContain(id);
  });

  it("só mostra um modelo em teste para quem tem o arquivo", () => {
    expect(ids([])).not.toContain("tucano2-0.5b");
    expect(ids(["tucano2-0.5b"])).toContain("tucano2-0.5b");
  });

  it("mantém o que a pessoa já baixou", () => {
    expect(ids(["sabia-7b"])).toContain("sabia-7b");
    for (const id of RESEARCH_ONLY) expect(findModelById(id)?.id).toBe(id);
  });
});
