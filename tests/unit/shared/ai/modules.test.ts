import { describe, expect, it } from "bun:test";
import { Glob } from "bun";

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
});
