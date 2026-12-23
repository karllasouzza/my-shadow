import { ThinkTagParser } from "@/shared/ai/text-generation/think-tag-parser";
import { describe, expect, it } from "bun:test";

function parseAll(tokens: string[]) {
  const parser = new ThinkTagParser();
  const parts = [...tokens.map((t) => parser.parse(t)), parser.flush()];
  return {
    token: parts.map((p) => p.token).join(""),
    reasoning: parts.map((p) => p.reasoning).join(""),
  };
}

describe("ThinkTagParser", () => {
  it("separa raciocínio e resposta", () => {
    expect(parseAll(["<think>", "pensando", "</think>", "resposta"])).toEqual({
      token: "resposta",
      reasoning: "pensando",
    });
  });

  it("aceita tudo em um único token", () => {
    expect(parseAll(["antes<think>meio</think>depois"])).toEqual({
      token: "antesdepois",
      reasoning: "meio",
    });
  });

  it("junta a tag de abertura dividida no começo do texto", () => {
    expect(parseAll(["<th", "ink>", "a", "</think>", "b"])).toEqual({
      token: "b",
      reasoning: "a",
    });
  });

  it("entrega no flush o texto curto que ficou retido", () => {
    expect(parseAll(["oi"])).toEqual({ token: "oi", reasoning: "" });
  });

  it("reset descarta o estado anterior", () => {
    const parser = new ThinkTagParser();
    parser.parse("<think>a");
    parser.reset();
    expect(parser.parse("resposta")).toEqual({ token: "resposta", reasoning: "" });
  });

  // FALHA CONHECIDA: a tag aparece no texto quando chega dividida depois dele.
  it.failing("junta a tag de abertura dividida no meio do texto", () => {
    expect(parseAll(["resposta <thi", "nk>a</think>b"])).toEqual({
      token: "resposta b",
      reasoning: "a",
    });
  });

  // FALHA CONHECIDA: sem reconhecer o fim, a resposta inteira vira raciocínio.
  it.failing("junta a tag de fechamento dividida", () => {
    expect(parseAll(["<think>a</thi", "nk>resposta"])).toEqual({
      token: "resposta",
      reasoning: "a",
    });
  });
});
