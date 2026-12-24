import { describe, expect, it } from "bun:test";
import { ToolEngine } from "@/shared/ai/tools/engine";
import { createFileTools } from "@/shared/ai/tools/handlers/device-files";
import type { FileSource } from "@/shared/device-files/types";

function setup(options: { error?: Error } = {}) {
  const source: FileSource = {
    list: async () => [
      { id: "1", name: "contrato.pdf", folder: "Download", modifiedAt: 0 },
    ],
    readText: async () => {
      if (options.error) throw options.error;
      return { text: "Multa de 2%.", truncated: false };
    },
  };
  const engine = new ToolEngine();
  for (const tool of createFileTools(source)) {
    expect(engine.register(tool).success).toBe(true);
  }
  return { engine };
}

describe("ferramentas de arquivos", () => {
  it("acha pelo conteúdo e devolve o trecho", async () => {
    const { engine } = setup();
    const result = await engine.execute("search_files", { query: "multa" });
    expect(result).toMatchObject({
      success: true,
      data: { files: [{ name: "contrato.pdf", excerpt: "Multa de 2%." }] },
    });
  });

  it("explica por que não leu", async () => {
    const locked = Object.assign(new Error(), { code: "ERR_PROTECTED_FILE" });
    const read = (options: { error?: Error }, name = "contrato.pdf") =>
      setup(options).engine.execute("read_file", { name });
    expect(await read({ error: locked })).toMatchObject({
      error: { code: "BLOCKED" },
    });
    expect(await read({ error: new Error("x") })).toMatchObject({
      error: { code: "PARSE_ERROR" },
    });
    expect(await read({}, "outro.pdf")).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });
});

it("uma ferramenta indisponível não roda, como a busca sem internet", async () => {
  const engine = new ToolEngine();
  let ran = false;
  engine.register({
    name: "web_search",
    description: "Search",
    inputSchema: { type: "object", properties: {} },
    isAvailable: async () => false,
    handler: async () => {
      ran = true;
      return { success: true, data: null };
    },
  });
  const result = await engine.execute("web_search", {});
  expect(result).toMatchObject({ error: { code: "UNAVAILABLE" } });
  expect(ran).toBe(false);
});
