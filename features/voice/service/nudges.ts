import type { Told } from "@/features/voice/model/live-voice-session";
import {
  ANY_TOPIC_QUESTIONS,
  NudgePlan,
  pickUnsaid,
  PREPARE_AFTER_MS,
  PRESENCE,
  REMEMBERED_NUDGES,
  type NudgeKind,
} from "@/features/voice/model/proactive";

/** Also of the last calls, but never saved. */
let recent: string[] = [];

interface NudgesDeps {
  firstWaitMs: number;
  /** Whether the cat may bring something up right now. */
  canTalk: () => boolean;
  /** Whether what the person said last can be asked about. */
  hasTopic: () => boolean;
  /** Makes the sound of what may be said, and `forget` throws it away. */
  rehearse: (phrase: string) => void;
  forget: () => void;
  tell: (phrase: string, onStart: () => void) => Promise<Told>;
  /** A question begins to be heard, so it is part of the conversation. */
  onAsked: (phrase: string) => void;
  onResult: (result: "answered" | "ignored" | "cut") => void;
}

/** Brings something up when the person stays quiet in a call. */
export function createNudges(deps: NudgesDeps) {
  const plan = new NudgePlan(deps.firstWaitMs);
  let isWaiting = false;
  /** When the person last began to make some sound. */
  let brokenAt = 0;
  let timers: ReturnType<typeof setTimeout>[] = [];
  /** Its sound is ready or being made. */
  let ready: string | null = null;

  const drop = () => {
    timers.forEach(clearTimeout);
    timers = [];
    if (ready) deps.forget();
    ready = null;
  };

  const prepare = (kind: NudgeKind) => {
    if (!deps.canTalk()) return;
    ready = pickUnsaid(
      kind === "question" ? ANY_TOPIC_QUESTIONS : PRESENCE,
      recent,
    );
    deps.rehearse(ready);
  };

  const talk = async (kind: NudgeKind) => {
    const phrase = ready;
    if (!phrase || !deps.canTalk()) return;
    // From here on, the sound is of whoever says it
    ready = null;
    // Counted even without sound, or a silent phone would keep the call open
    plan.said(kind);
    const told = await deps.tell(phrase, () => {
      recent = [phrase, ...recent].slice(0, REMEMBERED_NUDGES);
      if (kind === "question") deps.onAsked(phrase);
    });
    if (told === "cut") plan.cut();
    if (kind !== "question") return;
    if (told === "cut") deps.onResult("cut");
    else if (told === "said") plan.asked(Date.now());
  };

  const schedule = () => {
    const next = plan.next(deps.hasTopic());
    if (!next) return;
    const { kind, afterMs } = next;
    timers = [
      setTimeout(() => prepare(kind), PREPARE_AFTER_MS),
      setTimeout(() => void talk(kind), afterMs),
    ];
  };

  return {
    /** Whether the call is only waiting for the person to talk. */
    follow(value: boolean): void {
      if (value === isWaiting) return;
      isWaiting = value;
      drop();
      if (value) schedule();
      else brokenAt = Date.now();
    },
    opened: () => plan.said("opening"),
    /** A word of the person was understood. */
    answered(): void {
      const result = plan.answered(brokenAt);
      if (result) deps.onResult(result);
    },
    stop(): void {
      isWaiting = false;
      drop();
    },
  };
}
