import { frameLevel, FRAME_MS, SAMPLE_RATE } from "./turn-detector";

/** What people say to show that they are listening, not to take the turn. */
const LISTENING_SOUNDS = new Set(
  "a ah aha ahã aham ahn ã é eh ha hã hm hmm hum huhum ih mhm mm ó ô oh uh uhum um".split(
    " ",
  ),
);
/** Short enough to be said as fast as a clap. */
const COMMANDS = new Set(
  "chega espera espere não ok para pare parou pausa pausar pause pera peraí sim sombra".split(
    " ",
  ),
);

const FRAME_SAMPLES = (SAMPLE_RATE * FRAME_MS) / 1_000;
/** A clap fades at once, and a word goes on for longer. */
const SHORTEST_VOICE_FRAMES = 300 / FRAME_MS;
const FADED_RATIO = 0.1;

/** Whether some sound lasts as long as a word. */
export function hasVoiceLength(audio: Int16Array): boolean {
  const levels: number[] = [];
  for (let i = 0; i < audio.length; i += FRAME_SAMPLES) {
    levels.push(frameLevel(audio.subarray(i, i + FRAME_SAMPLES)));
  }
  const faded = Math.max(...levels) * FADED_RATIO;
  let run = 0;
  return levels.some((level) => {
    run = level > faded ? run + 1 : 0;
    return run >= SHORTEST_VOICE_FRAMES;
  });
}

/**
 * Whether what was heard over the cat asks her to stop and answer. The model
 * that listens writes some word even for a clap, so the sound counts too.
 */
export function isInterruption(text: string, audio: Int16Array): boolean {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "" && !LISTENING_SOUNDS.has(word));
  if (words.length === 0) return false;
  return words.some((word) => COMMANDS.has(word)) || hasVoiceLength(audio);
}

const PAUSE =
  "(pausa|pausar|pause|para|pare|parar|espera|espere|esperar|pera|perai|segura|(da|faz|faca) uma pausa|(so )?um (momento|minuto|minutinho|segundo|instante|pouco|pouquinho))";
const AROUND =
  "(ei|oi|sombra|agora|ai|entao|ta|ok|por favor|pode|poderia|voce|eu|quero|a|essa|historia|conversa|leitura|de falar|de ler|de contar|ja volto)";
const PAUSE_REQUEST = new RegExp(
  `^(${AROUND} )*${PAUSE}( (${AROUND}|${PAUSE}))*$`,
);

/** Whether the person only wants a pause, and says nothing else. */
export function asksForPause(text: string): boolean {
  const clean = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return PAUSE_REQUEST.test(clean);
}
