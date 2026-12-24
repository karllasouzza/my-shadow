// bun run perf:android [--rounds 3] [--out report.json] [--model file.gguf] [--cat]
// bun run perf:android --stories
// bun run perf:android --model file.gguf --as catalog-id [--import]
// bun run perf:android --voice --reference words.json [--out report.json]
//
// Measures the test version of the app on the connected phone. It never opens,
// changes or reads the real app; it only confirms that it stayed the same.
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { evaluate, summarize } from "./report.mjs";
import { evaluateVoice, voiceReport } from "./voice-report.mjs";

const PACKAGE = "com.myshadow.app.perf";
const REAL_PACKAGE = "com.myshadow.app";
const PHONE_FOLDER = "/data/local/tmp/my-shadow-perf";
const STEP_TIMEOUT_MS = 25 * 60_000;
const COOL_DOWN_MS = 20_000;

const { values: options } = parseArgs({
  options: {
    rounds: { type: "string", default: "3" },
    out: { type: "string", default: "perf-android.json" },
    model: { type: "string" },
    voice: { type: "boolean" },
    stories: { type: "boolean" },
    // Another name on the phone, to keep the model that is already there
    as: { type: "string", default: "model" },
    // Puts the model in the test app, ready for the chat
    import: { type: "boolean" },
    // Folder of a listening model to test, or "off" to go back to the pack
    listening: { type: "string" },
    // What was said in each recording; it stays out of the repository
    reference: { type: "string" },
    cat: { type: "boolean" },
  },
});
const PHONE_MODEL = `${PHONE_FOLDER}/${options.as}.gguf`;
const rounds = Number(options.rounds);
const reference = options.reference
  ? JSON.parse(readFileSync(options.reference, "utf8"))
  : { said: {} };
const recordings = encodeURIComponent(Object.keys(reference.said).join());
const measurements = [];
const checks = {};
const loads = [];

const adb = (...args) =>
  execFileSync("adb", args, { encoding: "utf8", maxBuffer: 1 << 26 }).trim();
const shell = (command) => adb("shell", command);
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const lastUpdate = (name) =>
  shell(`dumpsys package ${name}`).match(/lastUpdateTime=(.+)/)?.[1] ?? null;
const temperature = () =>
  Number(shell("dumpsys battery").match(/temperature: (\d+)/)[1]) / 10;
const memory = () => {
  const report = shell(`dumpsys meminfo ${PACKAGE}`);
  const mb = (label) =>
    Math.round(Number(report.match(`TOTAL ${label}:\\s+(\\d+)`)?.[1]) / 1024);
  return { pssMb: mb("PSS"), rssMb: mb("RSS") };
};

function prepare() {
  if (!/\tdevice$/m.test(adb("devices"))) fail("Conecte o celular pelo USB.");
  if (!lastUpdate(PACKAGE)) {
    fail(`Instale a versão de teste (${PACKAGE}). Veja docs/PERFORMANCE.md.`);
  }
  if (options.model) {
    shell(`mkdir -p ${PHONE_MODEL.replace(/\/[^/]+$/, "")}`);
    adb("push", options.model, PHONE_MODEL);
    shell(`chmod 644 ${PHONE_MODEL}`);
  }
  if (!shell(`ls ${PHONE_MODEL} 2>/dev/null || true`)) {
    fail("Envie um modelo com --model arquivo.gguf na primeira vez.");
  }
  shell("input keyevent KEYCODE_WAKEUP");
  if (/mDreamingLockscreen=true/.test(shell("dumpsys window"))) {
    fail("Desbloqueie a tela do celular e rode de novo.");
  }
}

/** Opens the app in one step and collects its events until it finishes. */
async function run(step, onEvent) {
  shell(`am force-stop ${PACKAGE}`);
  const log = spawn("adb", ["logcat", "-T", "1", "-s", "ReactNativeJS:V"]);
  // Without touches the screen would turn off and slow everything down
  const awake = setInterval(
    () => shell("input keyevent KEYCODE_WAKEUP"),
    10_000,
  );
  const timeout = setTimeout(() => log.kill(), STEP_TIMEOUT_MS);
  try {
    const link = `myshadowperf://perf?step=${step}&model=${encodeURIComponent(PHONE_MODEL)}&folder=${encodeURIComponent(PHONE_FOLDER)}&cat=${options.cat ? 1 : 0}&recordings=${recordings}&trial=${trial}`;
    shell(`am start -a android.intent.action.VIEW -d '${link}' ${PACKAGE}`);
    for await (const line of createInterface({ input: log.stdout })) {
      const json = line.match(/PERF (\{.*\})/)?.[1];
      if (!json) continue;
      const event = JSON.parse(json);
      if (event.event === "error") throw new Error(event.message);
      if (event.event === "done") return;
      onEvent(event);
    }
    throw new Error(`A etapa "${step}" não terminou em 25 minutos.`);
  } finally {
    clearInterval(awake);
    clearTimeout(timeout);
    log.kill();
    shell(`am force-stop ${PACKAGE}`);
  }
}

let trial = "";
if (options.listening) {
  prepare();
  if (options.listening !== "off") {
    const target = `${PHONE_FOLDER}/voice/listening-trial`;
    shell(`mkdir -p ${target}`);
    for (const name of ["encoder", "decoder", "joiner"]) {
      const file = `${name}.int8.onnx`;
      adb("push", `${options.listening}/${file}`, `${target}/${file}`);
    }
    adb("push", `${options.listening}/tokens.txt`, `${target}/tokens.txt`);
    shell(`chmod 755 ${target} && chmod 644 ${target}/*`);
    trial = encodeURIComponent(target);
  }
  await run("listening", () => {});
  console.log(`Escuta em teste: ${options.listening}`);
  process.exit();
}

let finished = false;
process.on("exit", () => {
  if (finished || !measurements.length) return;
  const partial = options.out.replace(/(\.json)?$/, ".partial.json");
  writeFileSync(
    partial,
    JSON.stringify({ measurements, checks, loads }, null, 2),
  );
  console.error(`Medição incompleta em ${partial}`);
});

prepare();
const before = lastUpdate(REAL_PACKAGE);
let startTemperature = 0;

const collect = (round) => (event) => {
  if (event.event === "start") startTemperature = temperature();
  if (event.event === "loaded") loads.push({ round, ...event });
  if (event.event === "check") checks[event.name] = event.value;
  if (event.event !== "end") return;
  const { event: _, ...measured } = event;
  const measurement = {
    round,
    ...measured,
    appFirstTokenMs: measured.firstTokenMs - measured.nativeFirstTokenMs,
    ...memory(),
    startTemperature,
    endTemperature: temperature(),
  };
  measurements.push(measurement);
  console.log(
    `${round}. ${measured.scenario}: ${measured.firstTokenMs} ms até o primeiro token, ` +
      `${measured.cachedTokens} tokens reaproveitados, ${measured.promptTokens} avaliados, ` +
      `${measured.tokensPerSecond.toFixed(1)} tok/s, ${measurement.pssMb} MB, ` +
      `${measurement.endTemperature} °C`,
  );
};

if (options.import) {
  await run("import", () => {});
  console.log(`${options.as} está no app de teste.`);
  process.exit();
}
if (options.stories) {
  await run("stories", (event) => console.log(JSON.stringify(event)));
  process.exit();
}
if (options.voice) {
  const results = [];
  await run("voice", (event) => {
    results.push({ ...event, ...memory(), temperature: temperature() });
    console.log(JSON.stringify(event));
  });
  const report = voiceReport(results, reference);
  finished = true;
  writeFileSync(options.out, `${JSON.stringify(report, null, 2)}\n`);
  for (const { name, ok, detail } of evaluateVoice(report)) {
    console.log(`${ok ? "✓" : "✗"} ${name}: ${detail}`);
  }
  process.exit();
}

for (let round = 1; round <= rounds; round++) {
  if (round > 1) await sleep(COOL_DOWN_MS);
  await run("session", collect(round));
  await run("reopened", collect(round));
}
await run("checks", collect(rounds));

const report = {
  date: new Date().toISOString(),
  commit: execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  package: PACKAGE,
  device: shell("getprop ro.product.model"),
  android: shell("getprop ro.build.version.release"),
  installedAppUnchanged: lastUpdate(REAL_PACKAGE) === before,
  rounds,
  scenarios: summarize(measurements),
  checks,
  loads,
  measurements,
};
finished = true;
writeFileSync(options.out, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\nRelatório: ${options.out}`);
const failed = evaluate(report).filter((result) => !result.ok);
for (const { name, detail } of failed) console.log(`✗ ${name}: ${detail}`);
