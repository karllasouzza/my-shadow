/** Pure part of the measurement: summary of the rounds and acceptance checks. */

const FIELDS = [
  "firstTokenMs",
  "nativeFirstTokenMs",
  "appFirstTokenMs",
  "totalMs",
  "nativeTotalMs",
  "cachedTokens",
  "promptTokens",
  "generatedTokens",
  "tokensPerSecond",
  "pssMb",
  "rssMb",
  "startTemperature",
  "endTemperature",
];

/** @param {number[]} values */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * One entry per scenario, with the median of each field.
 * @param {Record<string, any>[]} measurements
 * @returns {Record<string, Record<string, number>>}
 */
export function summarize(measurements) {
  const scenarios = Map.groupBy(measurements, (m) => m.scenario);
  return Object.fromEntries(
    [...scenarios].map(([scenario, runs]) => [
      scenario,
      {
        rounds: runs.length,
        ...Object.fromEntries(
          FIELDS.map((field) => [field, median(runs.map((run) => run[field]))]),
        ),
      },
    ]),
  );
}

const NEXT = "turno seguinte";
const REOPENED = "volta após reabrir";
const TOOL = "segunda volta de ferramenta";
const REQUIRED = ["primeira mensagem", NEXT, REOPENED, TOOL];

/**
 * @param {any} report
 * @returns {{ name: string, ok: boolean, detail: string }[]}
 */
export function evaluate(report) {
  const { scenarios, checks } = report;
  const next = scenarios[NEXT];
  const first = scenarios["primeira mensagem"];
  const reopened = scenarios[REOPENED];
  const cold = scenarios["conversa longa sem cache"];
  const cancelled = checks["texto após cancelar"];
  const all = Object.values(scenarios);

  return [
    [
      "turno seguinte avalia só o que é novo",
      next.promptTokens <= checks["turno seguinte"].limit,
      `${next.promptTokens} avaliados, limite ${checks["turno seguinte"].limit}`,
    ],
    [
      "ferramenta reaproveita o pedido anterior",
      checks.ferramenta.calls > 0 &&
        checks.ferramenta.secondCachedTokens >=
          checks.ferramenta.firstPromptTokens - 8,
      `${checks.ferramenta.secondCachedTokens} reaproveitados de ${checks.ferramenta.firstPromptTokens}`,
    ],
    [
      "cancelar não muda a resposta seguinte",
      cancelled.cancelledWith === "ABORTED" &&
        cancelled.equal &&
        cancelled.cachedTokens > 0,
      `${cancelled.cachedTokens} tokens vieram do cache`,
    ],
    [
      "volta após reabrir reaproveita o arquivo",
      reopened.cachedTokens >= cold.promptTokens * 0.9,
      `${reopened.cachedTokens} reaproveitados`,
    ],
    [
      "identificador próprio",
      report.package === "com.myshadow.app.perf" &&
        report.installedAppUnchanged,
      report.package,
    ],
    [
      "quatro cenários medidos",
      REQUIRED.every((scenario) => scenario in scenarios),
      Object.keys(scenarios).join(", "),
    ],
    [
      "mediana de 3 rodadas",
      all.every((scenario) => scenario.rounds >= 3),
      `${report.rounds} rodadas`,
    ],
    [
      "temperatura registrada",
      all.every((s) => s.startTemperature > 0 && s.endTemperature > 0),
      `${next.startTemperature} °C a ${next.endTemperature} °C`,
    ],
    [
      "tempo do app separado",
      all.every((s) => Number.isFinite(s.appFirstTokenMs)),
      `${next.appFirstTokenMs} ms fora do motor no turno seguinte`,
    ],
    [
      "repetir reaproveita a pergunta",
      checks.repetir.promptTokens <= 8 && checks.repetir.cachedTokens > 0,
      `${checks.repetir.promptTokens} avaliados`,
    ],
    [
      "trocar o raciocínio reaproveita o início",
      checks["raciocínio"].cachedTokens > 0 &&
        checks["raciocínio"].promptTokens <= checks["raciocínio"].limit,
      `${checks["raciocínio"].cachedTokens} reaproveitados`,
    ],
    [
      "mensagem interrompe a preparação",
      // With nothing to interrupt there is almost no wait
      checks["interromper a preparação"].delayMs > 100 &&
        checks["interromper a preparação"].delayMs <= 1200,
      `${checks["interromper a preparação"].delayMs} ms de espera`,
    ],
    [
      "metas de tempo e velocidade",
      next.firstTokenMs <= 4000 &&
        reopened.firstTokenMs <= 5000 &&
        !(first?.tokensPerSecond < 20),
      `${next.firstTokenMs} ms, ${reopened.firstTokenMs} ms, ${first?.tokensPerSecond.toFixed(1)} tok/s`,
    ],
  ].map(([name, ok, detail]) => ({ name, ok: Boolean(ok), detail }));
}
