import { describe, expect, it } from "bun:test";
import { ToolEngine } from "@/shared/ai/tools/engine";
import { createFileTools } from "@/shared/ai/tools/handlers/device-files";
import type { FileSource } from "@/shared/device-files/types";

function setup(options: { access?: boolean; error?: Error } = {}) {
  let access = options.access ?? true;
  let lists = 0;
  const source: FileSource = {
    list: async () => {
      lists++;
      return [
        { id: "1", name: "contrato.pdf", folder: "Download", modifiedAt: 0 },
      ];
    },
    readText: async () => {
      if (options.error) throw options.error;
      return { text: "Multa de 2%.", truncated: false };
    },
  };
  const engine = new ToolEngine();
  for (const tool of createFileTools(source, () => access)) {
    expect(engine.register(tool).success).toBe(true);
  }
  return {
    engine,
    lists: () => lists,
    allow: async () => (access = true),
  };
}

describe("ferramentas de arquivos", () => {
  it("não pergunta quando o acesso está ligado", async () => {
    const { engine } = setup();
    const result = await engine.execute("search_files", { query: "multa" });
    expect(result).toMatchObject({
      success: true,
      data: { files: [{ name: "contrato.pdf", excerpt: "Multa de 2%." }] },
    });
  });

  it("sem acesso, não toca nos arquivos até a pessoa permitir", async () => {
    const { engine, lists, allow } = setup({ access: false });
    expect(
      await engine.execute(
        "search_files",
        { query: "multa" },
        { requestConsent: async () => false },
      ),
    ).toMatchObject({ success: false, error: { code: "USER_DECLINED" } });
    expect(
      await engine.execute("read_file", { name: "contrato.pdf" }),
    ).toMatchObject({
      error: { code: "USER_DECLINED" },
    });
    expect(lists()).toBe(0);
    const allowed = await engine.execute(
      "search_files",
      { query: "multa" },
      { requestConsent: allow },
    );
    expect(allowed.success).toBe(true);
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

describe("ferramenta indisponível", () => {
  it("falha sem perguntar nada, como a busca na web sem internet", async () => {
    const engine = new ToolEngine();
    engine.register({
      name: "web_search",
      description: "Search",
      inputSchema: { type: "object", properties: {} },
      requiresConsent: true,
      isAvailable: async () => false,
      handler: async () => ({ success: true, data: null }),
    });
    let asked = false;
    const result = await engine.execute(
      "web_search",
      {},
      {
        requestConsent: async () => (asked = true),
      },
    );
    expect(result).toMatchObject({ error: { code: "UNAVAILABLE" } });
    expect(asked).toBe(false);
  });
});
