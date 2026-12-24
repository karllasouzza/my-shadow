import { describe, expect, it, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

mock.module("nativewind", () => ({ vars: (value: unknown) => value }));

const { rawColors } = await import("@/lib/themes");
const css = readFileSync(join(import.meta.dir, "../../../global.css"), "utf8");

function cssVars(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+): ([^;]+);/g)].map(([, name, value]) => [
      `--color-${name}`,
      value,
    ]),
  );
}

describe("cores do tema", () => {
  it.each([
    ["light", "\n  :root"],
    ["dark", ".dark:root"],
  ] as const)("global.css repete lib/themes.ts no modo %s", (scheme, selector) => {
    expect(cssVars(selector)).toMatchObject(rawColors.default[scheme]);
  });
});
