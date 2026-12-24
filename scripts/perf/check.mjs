// bun run perf:check [--voice] [report.json]
import { readFileSync } from "node:fs";
import { evaluate } from "./report.mjs";
import { evaluateVoice } from "./voice-report.mjs";

const args = process.argv.slice(2);
const isVoice = args[0] === "--voice";
const file =
  args[isVoice ? 1 : 0] ??
  (isVoice
    ? ".specs/features/voice-loop/evidence/voice-after.json"
    : ".specs/features/ai-kv-cache-tiers/evidence/perf-android.json");
const results = (isVoice ? evaluateVoice : evaluate)(
  JSON.parse(readFileSync(file, "utf8")),
);
for (const { name, ok, detail } of results) {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  console.log(`    ${detail}`);
}
process.exit(results.every((result) => result.ok) ? 0 : 1);
