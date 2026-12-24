// bun run perf:check [report.json]
import { readFileSync } from "node:fs";
import { evaluate } from "./report.mjs";

const file =
  process.argv[2] ??
  ".specs/features/ai-kv-cache-tiers/evidence/perf-android.json";
const results = evaluate(JSON.parse(readFileSync(file, "utf8")));
for (const { name, ok, detail } of results) {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  console.log(`    ${detail}`);
}
process.exit(results.every((result) => result.ok) ? 0 : 1);
