import { SentenceReader } from "@/features/voice/model/speech-text";
import type { Speaker } from "@/features/voice/service/speaker";

/** Calls `onText` with the whole answer so far. */
export type WriteReply<T> = (
  signal: AbortSignal,
  onText: (text: string) => void,
) => Promise<T>;

interface Draft<T> {
  /** What the person had said. */
  said: string;
  written: string;
  stopper: AbortController;
  onText: ((text: string) => void) | null;
  result: Promise<T>;
}

/**
 * An answer that begins in a pause of the person, before it is certain that they
 * are done. Nobody sees or hears it until `take`, and `discard` leaves no trace.
 */
export function createDraftReplies<T>(
  speaker: Pick<Speaker, "rehearse" | "forget">,
) {
  let current: Draft<T> | null = null;

  const discard = () => {
    current?.stopper.abort();
    current = null;
    speaker.forget();
  };

  return {
    start(said: string, write: WriteReply<T>): void {
      if (current?.said === said) return;
      discard();
      const stopper = new AbortController();
      const reader = new SentenceReader();
      let isRehearsed = false;
      const rehearse = ([first]: string[]) => {
        if (!first || isRehearsed || stopper.signal.aborted) return;
        isRehearsed = true;
        speaker.rehearse(first);
      };
      const draft: Omit<Draft<T>, "result"> = {
        said,
        written: "",
        stopper,
        onText: null,
      };
      const result = write(stopper.signal, (text) => {
        if (stopper.signal.aborted) return;
        draft.written = text;
        // Once it is taken, whoever follows it also says it
        if (draft.onText) return draft.onText(text);
        rehearse(reader.read(text));
      }).then((value) => {
        if (!draft.onText) rehearse(reader.finish(draft.written));
        return value;
      });
      // Whoever takes the draft handles the failure
      result.catch(() => {});
      current = Object.assign(draft, { result });
    },

    /**
     * Goes on with the draft as the real answer. Null when there is none for
     * what the person said in the end.
     */
    take(said: string): WriteReply<T> | null {
      const draft = current;
      if (!draft || draft.said !== said) {
        discard();
        return null;
      }
      current = null;
      return async (signal, onText) => {
        const stop = () => draft.stopper.abort();
        signal.addEventListener("abort", stop, { once: true });
        if (signal.aborted) stop();
        draft.onText = onText;
        if (draft.written && !signal.aborted) onText(draft.written);
        try {
          return await draft.result;
        } finally {
          signal.removeEventListener("abort", stop);
        }
      };
    },

    discard,
  };
}
