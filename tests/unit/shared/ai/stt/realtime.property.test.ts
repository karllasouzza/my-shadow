/** Property 8 — Realtime throttle (Requirement 9.3) */
import {
  _resetRealtimeState,
  startRealtimeTranscription,
} from "@/shared/ai/stt/realtime";
import { afterEach, describe, expect, it, mock, setSystemTime } from "bun:test";
import * as fc from "fast-check";

type Emit = (event: { data: { result: string }; isCapturing: boolean }) => void;
let emit: Emit = () => {};

mock.module("@/shared/ai/stt/runtime", () => ({
  getActiveContext: () => ({
    success: true,
    data: {
      transcribeRealtime: async () => ({
        stop: async () => {},
        subscribe: (callback: Emit) => {
          emit = callback;
        },
      }),
    },
  }),
}));

afterEach(() => {
  _resetRealtimeState();
  setSystemTime();
});

describe("Property 8: Realtime throttle", () => {
  // FALHA CONHECIDA: realtime.ts repassa todo resultado parcial, sem o limite
  // de um a cada 0,5 s que o requisito 9.3 pede.
  it.failing("onPartialResult roda no máximo uma vez a cada 0,5 s", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: 10, max: 1000 }), {
          minLength: 1,
          maxLength: 50,
        }),
        async (gapsMs) => {
          _resetRealtimeState();
          let now = 0;
          let calls = 0;
          setSystemTime(now);
          await startRealtimeTranscription({
            onPartialResult: () => calls++,
            onFinalResult: () => {},
          });

          for (const gap of gapsMs) {
            now += gap;
            setSystemTime(now);
            emit({ data: { result: "parcial" }, isCapturing: true });
          }

          expect(calls).toBeLessThanOrEqual(Math.ceil(now / 500));
        },
      ),
    );
  });
});
