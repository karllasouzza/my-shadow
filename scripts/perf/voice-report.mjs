/** Pure part of the voice measurement. The report never has what was said. */
import { median } from "./report.mjs";

const SCENARIOS = ["conversa nova", "turno seguinte", "conversa longa"];
const TURN = "turno: ";
const HEARD = "transcrição ";
const MANY = "vinte turnos: ";

/** @param {string} text */
const words = (text) =>
  text
    .toLowerCase()
    .normalize("NFC")
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Words changed, missing or extra.
 * @param {string} said
 * @param {string} heard
 */
export function wordErrors(said, heard) {
  const right = words(said);
  let previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (const [i, word] of words(heard).entries()) {
    const current = [i + 1];
    for (const [j, other] of right.entries()) {
      current.push(
        Math.min(
          previous[j] + (word === other ? 0 : 1),
          previous[j + 1] + 1,
          current[j] + 1,
        ),
      );
    }
    previous = current;
  }
  return previous[right.length];
}

/**
 * @param {any[]} events
 * @param {{ said: Record<string, string>, whisperBaseErrors: number }} reference
 */
export function voiceReport(events, { said, whisperBaseErrors }) {
  let errors = 0;
  const kept = events.map((event) => {
    if (typeof event.value?.text !== "string") return event;
    const { text, ...value } = event.value;
    value.wordErrors = wordErrors(said[event.name.slice(HEARD.length)], text);
    errors += value.wordErrors;
    return { ...event, value };
  });
  return { errors, whisperBaseErrors, events: kept };
}

/**
 * @param {any} report
 * @returns {{ name: string, ok: boolean, detail: string }[]}
 */
export function evaluateVoice({ errors, whisperBaseErrors, events }) {
  const named = (/** @type {string} */ start) =>
    events.filter((/** @type {any} */ e) => e.name?.startsWith(start));
  const heard = named(HEARD).map((e) => e.value.ms);
  const turns = SCENARIOS.map((name) => named(TURN + name).map((e) => e.value));
  const sounds = turns.map((runs) => median(runs.map((v) => v.firstSoundMs)));
  const extra = turns.flat().map((v) => v.promptTokens - v.newTokens);
  const STEPS = ["understoodMs", "firstTextMs", "firstSoundMs"];
  const [close] = named("fechar");
  const [closed] = named("depois de fechar");
  const pss = events.map((/** @type {any} */ e) => e.pssMb).filter(Boolean);
  const many = named(MANY);
  const open = many.at(-1);
  const stops = named("interromper: ").map((e) => e.value.ms);
  const growth = many.at(-1)?.pssMb - many[4]?.pssMb;

  return [
    [
      "entende melhor que o Whisper Base",
      errors < whisperBaseErrors,
      `${errors} palavras erradas contra ${whisperBaseErrors}`,
    ],
    [
      "transcreve em até 2 s",
      heard.length > 0 && Math.max(...heard) <= 2000,
      `${heard.join(", ")} ms`,
    ],
    [
      "turno por voz avalia só o que é novo",
      extra.length > 0 && Math.max(...extra) <= 64,
      `até ${Math.max(...extra)} tokens além dos novos`,
    ],
    [
      "começa a falar em até 5 s",
      sounds.every((ms) => ms <= 5000),
      SCENARIOS.map((name, i) => `${name} ${sounds[i]} ms`).join(", "),
    ],
    [
      "usa até 2.300 MB com os três modelos",
      Math.max(...pss) <= 2300,
      `${Math.max(...pss)} MB no pico`,
    ],
    [
      "não acumula memória em 20 turnos",
      many.length === 20 && growth <= 50,
      `${growth} MB do turno 5 ao 20`,
    ],
    [
      "para o som em até 300 ms",
      stops.length >= 3 && Math.max(...stops) <= 300,
      `${stops.join(", ")} ms`,
    ],
    [
      "fecha em até 2 s e devolve a memória",
      close?.value.ms <= 2000 && open?.pssMb - closed?.pssMb >= 700,
      `${close?.value.ms} ms, de ${open?.pssMb} para ${closed?.pssMb} MB`,
    ],
    [
      "mede os três cenários em 3 rodadas",
      turns.every(
        (runs) =>
          runs.length >= 3 &&
          runs.every((v) => STEPS.every((step) => v[step] > 0)),
      ),
      turns.map((runs) => runs.length).join(", "),
    ],
    [
      "registra memória e temperatura",
      events.every((/** @type {any} */ e) => e.pssMb > 0 && e.temperature > 0),
      `${events[0]?.temperature} °C a ${events.at(-1)?.temperature} °C`,
    ],
  ].map(([name, ok, detail]) => ({
    name: String(name),
    ok: Boolean(ok),
    detail: String(detail),
  }));
}
