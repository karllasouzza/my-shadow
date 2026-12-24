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

/** What a file takes from others, by name or through `namespace.name`. */
function importedNames(code: string): Set<string> {
  const names = new Set<string>();
  const lists = code.matchAll(
    /\b(?:import|const|let)\b[^;{]*\{([^}]*)\}\s*(?:from|=\s*(?:\(?await import|require|getManager))/g,
  );
  for (const [, list] of lists) {
    for (const name of list.match(/[\w$]+/g) ?? []) names.add(name);
  }
  const namespaces = code.matchAll(
    /import \* as (\w+)|(?:const|let) (\w+) =\s*await import/g,
  );
  for (const [, a, b] of namespaces) {
    for (const [, name] of code.matchAll(
      new RegExp(`\\b${a ?? b}\\.([\\w$]+)`, "g"),
    )) {
      names.add(name);
    }
  }
  return names;
}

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
    // The other shape, { ok: true, data }, only exists in the long-term memory,
    // which is not part of the AI modules
    expect(
      declaring(/\bok: (true|false)\b/).filter(
        (path) => !/^(shared|features)\/(memory|documents)\//.test(path),
      ),
    ).toEqual([]);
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
    // Loading ESLint takes seconds when the computer is busy
  }, 30_000);

  it("não há exportação sem uso", async () => {
    const app = await read("{app,features,modules,shared}/**/*.{ts,tsx}");
    // The tests of voice, tools and downloads also count as use
    const files = [...app, ...(await read("tests/**/*.{ts,tsx}"))];
    const isIndex = (path: string) => /^shared\/ai\/.*index\.ts$/.test(path);
    const imported = files.map(([, code]) => importedNames(code));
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
          ([other, text], index) =>
            other !== path &&
            !isIndex(other) &&
            (imported[index].has(name) ||
              // Tests that load the module as a whole, by its path
              (text.includes(`("@/${path.replace(/\.tsx?$/, "")}")`) &&
                text.includes(`.${name}(`))),
        );
        if (!isUsed && !isIndex(path)) unused.push(`${path}: ${name}`);
      }
    }
    expect(unused).toEqual([]);
  });
});
