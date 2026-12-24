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
