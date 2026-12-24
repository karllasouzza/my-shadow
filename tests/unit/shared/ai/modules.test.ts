import { describe, expect, it } from "bun:test";
import { Glob } from "bun";
import { ESLint } from "eslint";

const read = async (pattern: string) => {
  const files = new Map<string, string>();
  for (const path of new Glob(pattern).scanSync()) {
    files.set(path, await Bun.file(path).text());
  }
  return files;
};

describe("modules", () => {
  it("cada responsabilidade tem seu módulo", async () => {
    // What only one module may do, and the module that does it
    const owners: [RegExp, string][] = [
      [/\binitLlama\(/, "shared/ai/text-generation/"],
      [/\bcreateDownloadResumable\(/, "shared/ai/models/downloads.ts"],
      [/\bencryptFile\(/, "shared/ai/context-cache/"],
      [/\bgetBackendDevicesInfo\(/, "shared/device.ts"],
      [/\bclass ToolEngine\b/, "shared/ai/tools/"],
      [/\binitWhisper\(/, "shared/ai/stt/"],
    ];
    const files = await read("{app,features,shared}/**/*.{ts,tsx}");
    for (const [action, owner] of owners) {
      const doing = [...files].filter(([, code]) => action.test(code));
      expect(doing.length).toBeGreaterThan(0);
      for (const [path] of doing) expect(path).toStartWith(owner);
    }
  });

  it("há um único tipo Result", async () => {
    const files = await read("{app,features,modules,shared}/**/*.{ts,tsx}");
    const declaring = (name: RegExp) =>
      [...files].filter(([, code]) => name.test(code)).map(([path]) => path);
    expect(declaring(/\b(type|interface) Result\b[^;]*=/)).toEqual([
      "shared/utils/app-error.ts",
    ]);
    // The other shape, { ok: true, data }, no longer exists
    expect(declaring(/\bok: (true|false)\b/)).toEqual([]);
    expect(declaring(/\btype \w*ErrorCode\b[^;]*=/)).toEqual([
      "shared/utils/app-error.ts",
    ]);
  });

  it("telas importam só pelo index", async () => {
    const eslint = new ESLint();
    const problems = async (from: string) => {
      const [result] = await eslint.lintText(`import "${from}";\n`, {
        filePath: "features/chat/view-model/example.ts",
      });
      return result.messages.map((message) => message.ruleId);
    };
    expect(await problems("@/shared/ai/tools/consent")).toContain(
      "no-restricted-imports",
    );
    expect(await problems("@/shared/ai/tools")).not.toContain(
      "no-restricted-imports",
    );

    const files = await read("{app,features,modules,shared}/**/*.{ts,tsx}");
    const reachingInside = [...files].filter(([, code]) =>
      /["']@\/shared\/ai\/[^/"']+\/[^"']+["']/.test(code),
    );
    expect(reachingInside.map(([path]) => path)).toEqual([]);
  });

  it("não há exportação sem uso", async () => {
    const app = await read("{app,features,modules,shared}/**/*.{ts,tsx}");
    // The tests of voice, tools and downloads also count as use
    const files = [...app, ...(await read("tests/**/*.{ts,tsx}"))];
    const isIndex = (path: string) => /^shared\/ai\/.*index\.ts$/.test(path);
    const unused: string[] = [];
    for (const [path, code] of app) {
      if (!path.startsWith("shared/ai/") && path !== "shared/device.ts") {
        continue;
      }
      const declared = code.matchAll(
        /^export (?:async )?(?:const|function|class|type|interface) ([\w$]+)/gm,
      );
      for (const [, name] of declared) {
        const isUsed = files.some(
          ([other, text]) =>
            other !== path &&
            !isIndex(other) &&
            !other.endsWith("modules.test.ts") &&
            text.split(/[^\w$]+/).includes(name),
        );
        if (!isUsed && !isIndex(path)) unused.push(`${path}: ${name}`);
      }
    }
    expect(unused).toEqual([]);
  });
});
