import type { NudgeCounts } from "@/database/memory/types";
import { normalize } from "@/shared/memory/text";

/** When the sound of what may be said in this silence begins to be made. */
export const PREPARE_AFTER_MS = 3_000;
const FIRST_WAIT_MS = 10_000;
/** For who often cuts the cat short. */
const LONGER_FIRST_WAIT_MS = 15_000;
/** After what she says is ignored or cut. */
const RELUCTANT_WAIT_MS = 20_000;
export const PRESENCE_WAIT_MS = 12_000;
/** The opening counts too, and this is what lets a forgotten call end. */
const MAX_UNANSWERED = 2;

const WEEK_MS = 7 * 86_400_000;
const MAX_CUT_SHARE = 0.3;

export const REMEMBERED_NUDGES = 10;

/** Short, so that each one is a single piece of sound, made before its time. */
export const PRESENCE: readonly string[] = [
  "Pode pensar, eu espero.",
  "Estou aqui, sem pressa.",
  "Fica no seu tempo.",
];

/**
 * They fit whatever the person told, and are one more than those not to repeat.
 * The small model could not write better ones: at most a quarter of what it
 * asked in 40 pauses made sense (voice-proactive/evidence/tom.txt).
 */
export const ANY_TOPIC_QUESTIONS: readonly string[] = [
  "O que mais pesou nisso para você?",
  "O que você queria que acontecesse?",
  "O que passou pela sua cabeça nessa hora?",
  "Por onde isso começou?",
  "Que parte disso é a mais importante para você?",
  "O que ainda falta dizer sobre isso?",
  "O que você faria se dependesse só de você?",
  "Como você gostaria que isso continuasse?",
  "O que mais surpreendeu você nisso?",
  "Quem mais faz parte dessa história?",
  "O que você diria a alguém na mesma situação?",
];

export type NudgeKind = "question" | "presence";

/**
 * What the cat may say in the silences of one call, and after how long. The
 * times are in milliseconds since the last sound.
 */
export class NudgePlan {
  private unanswered = 0;
  private last: "opening" | NudgeKind | null = null;
  /** When her last question ended, until the person answers something. */
  private askedAt: number | null = null;
  private isReluctant = false;
  private wasCut = false;

  constructor(private readonly firstWaitMs: number) {}

  next(hasTopic: boolean): { kind: NudgeKind; afterMs: number } | null {
    if (this.unanswered >= MAX_UNANSWERED) return null;
    if (this.last === "question") {
      return this.isReluctant
        ? null
        : { kind: "presence", afterMs: PRESENCE_WAIT_MS };
    }
    return {
      kind: this.unanswered === 0 && hasTopic ? "question" : "presence",
      afterMs: this.isReluctant ? RELUCTANT_WAIT_MS : this.firstWaitMs,
    };
  }

  said(kind: "opening" | NudgeKind): void {
    this.last = kind;
    this.wasCut = false;
    // After the one that only says that she is there, there is no other
    this.unanswered = kind === "presence" ? MAX_UNANSWERED : 1;
  }

  /** A question was heard until its end. */
  asked(now: number): void {
    this.askedAt = now;
  }

  cut(): void {
    this.wasCut = true;
    this.isReluctant = true;
  }

  /**
   * A word was understood in what the person began to say at `now`. Tells what
   * became of the question before it, if there was one.
   */
  answered(now: number): "answered" | "ignored" | null {
    const { askedAt, last } = this;
    this.unanswered = 0;
    this.last = null;
    this.askedAt = null;
    if (askedAt === null) {
      // Talking after she said that she is there is answering her
      if (last === "presence" && !this.wasCut) this.isReluctant = false;
      return null;
    }
    this.isReluctant = last === "presence" || now - askedAt > PRESENCE_WAIT_MS;
    return this.isReluctant ? "ignored" : "answered";
  }
}

/** Waits longer when the person often talks over what she brings up. */
export function firstWait(
  counts: NudgeCounts | undefined,
  now: number = Date.now(),
): number {
  if (!counts || now - counts.since < WEEK_MS) return FIRST_WAIT_MS;
  const { answered, ignored, cut } = counts;
  return cut > (answered + ignored + cut) * MAX_CUT_SHARE
    ? LONGER_FIRST_WAIT_MS
    : FIRST_WAIT_MS;
}

/** One that was not said lately. */
export function pickUnsaid(
  options: readonly string[],
  recent: readonly string[],
  random: () => number = Math.random,
): string {
  const unsaid = options.filter((option) => !recent.includes(option));
  const from = unsaid.length > 0 ? unsaid : options;
  return from[Math.floor(random() * from.length)];
}

const HINT = "Responda e termine com uma pergunta curta sobre isso.";
/** The third answer of each three only answers. */
const HINT_CYCLE = 3;

/** `count` is how many answers of plain conversation came before this one. */
export const withQuestionHint = (text: string, count: number): string =>
  count % HINT_CYCLE === HINT_CYCLE - 1 ? text : `${text}\n\n(${HINT})`;

/** Greetings, goodbyes and thanks, which a question would only stretch. */
const CLOSED =
  /^(oi+|ola|opa|e ai|bom dia|boa (tarde|noite)|(entao )?tchau|ate (logo|mais|amanha|depois)|valeu|(muito )?obrigad[oa]|vou (desligar|dormir|indo|nessa)|falou|nada|sim|nao|ok|ta( bom)?)\b( (sombra|ta|viu|por hoje|agora|entao|mesmo|por enquanto))*$|\b(tchau|vou desligar|ate amanha|boa noite)\b/;
const ASKS =
  /^(e |mas |entao |sombra )*(o que|que|qual|quais|quem|quando|onde|como|quant[oa]s?|por que|voce (sabe|pode|consegue)|me (diz|fala|explica|conta|ajuda|da)|explica|fala|conta|sera que|(posso|pode|devo|sabe|existe|tem como))\b/;

/** Whether the person is telling something, and not asking for it. */
export function invitesQuestion(text: string): boolean {
  const clean = normalize(text);
  return !text.trim().endsWith("?") && !CLOSED.test(clean) && !ASKS.test(clean);
}
