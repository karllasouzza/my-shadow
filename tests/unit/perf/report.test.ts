import { describe, expect, it } from "bun:test";
import { evaluate, median, summarize } from "../../../scripts/perf/report.mjs";

const measured = (scenario: string, values: object = {}) => ({
  scenario,
  firstTokenMs: 2000,
  nativeFirstTokenMs: 1900,
  appFirstTokenMs: 100,
  totalMs: 5000,
  nativeTotalMs: 4800,
  cachedTokens: 1000,
  promptTokens: 60,
  generatedTokens: 96,
  tokensPerSecond: 25,
  pssMb: 1100,
  rssMb: 1200,
  startTemperature: 36,
  endTemperature: 37,
  ...values,
});

const goodReport = () => ({
  package: "com.myshadow.app.perf",
  installedAppUnchanged: true,
  rounds: 3,
  scenarios: summarize(
    [1, 2, 3].flatMap(() => [
      measured("primeira mensagem"),
      measured("conversa longa sem cache", { promptTokens: 1050 }),
      measured("turno seguinte"),
      measured("segunda volta de ferramenta"),
      measured("volta após reabrir"),
    ]),
  ),
  checks: {
    "turno seguinte": { limit: 150 },
    ferramenta: { calls: 1, firstPromptTokens: 300, secondCachedTokens: 320 },
    repetir: { promptTokens: 1, cachedTokens: 500 },
    raciocínio: { promptTokens: 80, cachedTokens: 500, limit: 80 },
    "interromper a preparação": { delayMs: 1200, preparedTokens: 64 },
    "texto após cancelar": {
      cancelledWith: "ABORTED",
      equal: true,
      cachedTokens: 500,
    },
  },
});
const failures = (report: object) =>
  evaluate(report)
    .filter((result) => !result.ok)
    .map((result) => result.name);

describe("perf report", () => {
  it("calcula a mediana", () => {
    expect(median([9, 1, 5])).toBe(5);
    expect(median([1, 9])).toBe(5);
  });

  it("resume as rodadas de cada cenário", () => {
    const summary = summarize([
      measured("turno seguinte", { firstTokenMs: 3000 }),
      measured("turno seguinte", { firstTokenMs: 1000 }),
      measured("turno seguinte", { firstTokenMs: 1500 }),
      measured("primeira mensagem"),
    ]);
    expect(summary["turno seguinte"]).toMatchObject({
      rounds: 3,
      firstTokenMs: 1500,
    });
    expect(summary["primeira mensagem"].rounds).toBe(1);
  });

  it("aprova uma medição dentro das metas", () => {
    expect(failures(goodReport())).toEqual([]);
  });

  it("reprova cada desvio", () => {
    const next = "turno seguinte";
    const cases: [string, (report: any) => void][] = [
      [
        "turno seguinte avalia só o que é novo",
        (r) => (r.scenarios[next].promptTokens = 151),
      ],
      [
        "ferramenta reaproveita o pedido anterior",
        (r) => (r.checks.ferramenta.secondCachedTokens = 0),
      ],
      [
        "cancelar não muda a resposta seguinte",
        (r) => (r.checks["texto após cancelar"].equal = false),
      ],
      [
        "volta após reabrir reaproveita o arquivo",
        (r) => (r.scenarios["volta após reabrir"].cachedTokens = 100),
      ],
      ["identificador próprio", (r) => (r.installedAppUnchanged = false)],
      [
        "quatro cenários medidos",
        (r) => delete r.scenarios["primeira mensagem"],
      ],
      ["mediana de 3 rodadas", (r) => (r.scenarios[next].rounds = 2)],
      [
        "temperatura registrada",
        (r) => (r.scenarios[next].endTemperature = NaN),
      ],
      [
        "tempo do app separado",
        (r) => (r.scenarios[next].appFirstTokenMs = NaN),
      ],
      [
        "repetir reaproveita a pergunta",
        (r) => (r.checks.repetir.promptTokens = 9),
      ],
      [
        "trocar o raciocínio reaproveita o início",
        (r) => (r.checks["raciocínio"].promptTokens = 81),
      ],
      [
        "cancelar não muda a resposta seguinte",
        (r) => (r.checks["texto após cancelar"].cancelledWith = ""),
      ],
      [
        "mensagem interrompe a preparação",
        (r) => (r.checks["interromper a preparação"].preparedTokens = 0),
      ],
      [
        "mensagem interrompe a preparação",
        (r) => (r.checks["interromper a preparação"].delayMs = 1201),
      ],
      [
        "metas de tempo e velocidade",
        (r) => (r.scenarios[next].firstTokenMs = 4001),
      ],
      [
        "metas de tempo e velocidade",
        (r) => (r.scenarios["volta após reabrir"].firstTokenMs = 5001),
      ],
      [
        "metas de tempo e velocidade",
        (r) => (r.scenarios["primeira mensagem"].tokensPerSecond = 19.9),
      ],
    ];
    for (const [name, damage] of cases) {
      const report = goodReport();
      damage(report);
      expect(failures(report)).toEqual([name]);
    }
  });
});
