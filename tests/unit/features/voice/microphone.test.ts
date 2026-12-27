import { beforeEach, describe, expect, it, mock } from "bun:test";

let emit: (base64: string) => void = () => {};
let opened: { audioSource: number }[] = [];
let stops = 0;
mock.module("@fugood/react-native-audio-pcm-stream", () => ({
  default: {
    init: async (options: { audioSource: number }) => void opened.push(options),
    on: (_: string, listener: typeof emit) => {
      emit = listener;
      return { remove() {} };
    },
    start() {},
    stop: async () => void stops++,
  },
}));

const { createEars, openMicrophone } =
  await import("@/features/voice/service/microphone");

const FRAME = 1_600;
const settled = () => new Promise((resolve) => setTimeout(resolve, 1));

/** Each frame is 100 ms. */
async function hear(level: number, frames: number) {
  const frame = new Int16Array(FRAME).fill(level * 32_768);
  const base64 = Buffer.from(frame.buffer).toString("base64");
  for (let i = 0; i < frames; i++) emit(base64);
  await settled();
}
const talk = (frames: number) => hear(0.1, frames);
const silence = (frames: number) => hear(0.003, frames);

interface Job {
  frames: number;
  resolve: (text: string) => void;
  reject: (error: Error) => void;
}
let jobs: Job[] = [];
let noises = 0;
let shown: string[] = [];
const transcribe = (audio: Int16Array) =>
  new Promise<string>((resolve, reject) => {
    jobs.push({ frames: audio.length / FRAME, resolve, reject });
  });

const signal = new AbortController().signal;
async function open(isLive = false) {
  const ears = createEars(transcribe, () => {});
  const finish = new AbortController();
  let turn: Int16Array | null | undefined;
  void ears
    .listen({
      signal,
      finish: finish.signal,
      onSpeechStart() {},
      onNoise: () => (noises += 1),
      ...(isLive && { onText: (text: string) => void shown.push(text) }),
    })
    .then((audio) => (turn = audio));
  await new Promise((resolve) => setTimeout(resolve, 310));
  await silence(4);
  return { ears, finish, turn: () => turn };
}

beforeEach(() => {
  jobs = [];
  shown = [];
});

describe("microphone", () => {
  it("descarta um ruído que parecia voz e continua ouvindo", async () => {
    noises = 0;
    const { turn } = await open();
    await hear(0.05, 40);
    expect(noises).toBe(1);
    await silence(20);
    expect(turn()).toBeUndefined();
    expect(jobs).toEqual([]);
    await talk(10);
    await silence(12);
    // Nothing of the noise is left in the turn
    expect(turn()!.length / 1_600).toBeLessThan(35);
  });

  it("mostra o que entendeu enquanto a pessoa ainda fala", async () => {
    const { ears, turn } = await open(true);
    await talk(8);
    expect(jobs).toHaveLength(1);
    // Not one more until this one is done
    await talk(8);
    expect(jobs).toHaveLength(1);
    jobs[0].resolve("Hoje eu");
    await settled();
    expect(shown).toEqual(["Hoje eu"]);

    await silence(3);
    jobs[1].resolve("Hoje eu acordei cedo.");
    await settled();
    await talk(8);
    // After a pause, only what is new is heard again
    expect(jobs[2].frames).toBeLessThan(10);
    jobs[2].resolve("E fui correr.");
    await settled();
    expect(shown.at(-1)).toBe("Hoje eu acordei cedo. E fui correr.");

    // The answer uses the whole turn, not what was on the screen
    await silence(3);
    expect(jobs[3].frames).toBeGreaterThan(25);
    jobs[3].resolve("Hoje eu acordei cedo e fui correr.");
    await silence(9);
    expect(await ears.understand(turn()!, signal)).toBe(
      "Hoje eu acordei cedo e fui correr.",
    );
  });

  it("a pausa espera o texto ao vivo que estava em andamento", async () => {
    const { ears, turn } = await open(true);
    await talk(8);
    await silence(3);
    expect(jobs).toHaveLength(1);
    jobs[0].reject(new Error("broken"));
    await settled();
    expect(jobs).toHaveLength(2);
    jobs[1].resolve("Tudo bem?");
    await settled();
    await silence(4);
    expect(await ears.understand(turn()!, signal)).toBe("Tudo bem?");
  });

  it("começa a transcrever em 300 ms de pausa", async () => {
    const { turn } = await open();
    await talk(10);
    await silence(2);
    expect(jobs).toHaveLength(0);
    await silence(1);
    expect(jobs).toHaveLength(1);
    expect(turn()).toBeUndefined();
    // 400 ms from before the voice, the speech and the pause
    expect(jobs[0].frames).toBe(17);
  });

  it("descarta a transcrição quando a fala continua", async () => {
    const { ears, turn } = await open();
    await talk(10);
    await silence(3);
    await talk(5);
    jobs[0].resolve("Hoje acordei.");
    await settled();
    await silence(8);
    // A whole turn, not one cut at 700 ms by the discarded text
    expect(turn()).toBeUndefined();
    expect(jobs).toHaveLength(2);
    jobs[1].resolve("Hoje acordei cedo e");
    await silence(4);
    expect(await ears.understand(turn()!, signal)).toBe("Hoje acordei cedo e");
  });

  it("aproveita a transcrição da pausa", async () => {
    const { ears, turn } = await open();
    await talk(10);
    await silence(3);
    jobs[0].resolve("Tudo bem?");
    await settled();
    await silence(4);
    expect(turn()).toBeInstanceOf(Int16Array);
    expect(await ears.understand(turn()!, signal)).toBe("Tudo bem?");
    expect(jobs).toHaveLength(1);
  });

  it("avisa o que entendeu na pausa, e quando a pessoa continua", async () => {
    const events: string[] = [];
    void createEars(transcribe, () => {}).listen({
      signal,
      finish: new AbortController().signal,
      onSpeechStart() {},
      onNoise() {},
      onPause: (text) => events.push(text),
      onResume: () => events.push("-"),
    });
    await new Promise((resolve) => setTimeout(resolve, 310));
    await talk(10);
    await silence(4);
    jobs.at(-1)!.resolve("Hoje eu");
    await settled();
    expect(events).toEqual(["Hoje eu"]);
    await talk(3);
    expect(events.slice(1)).toEqual(["-"]);
  });

  it("espera o silêncio inteiro quando o ponto final não é confiável", async () => {
    const ears = createEars(
      transcribe,
      () => {},
      undefined,
      () => false,
    );
    let isOver = false;
    void ears
      .listen({
        signal,
        finish: new AbortController().signal,
        onSpeechStart() {},
        onNoise() {},
      })
      .then(() => (isOver = true));
    await new Promise((resolve) => setTimeout(resolve, 310));
    await silence(4);
    await talk(10);
    await silence(3);
    jobs[0].resolve("O que me faz bem.");
    await settled();
    await silence(8);
    expect(isOver).toBe(false);
    await silence(1);
    expect(isOver).toBe(true);
  });

  it("faz uma transcrição por vez", async () => {
    const { ears, turn } = await open();
    await talk(10);
    await silence(3);
    await talk(5);
    await silence(4);
    expect(jobs).toHaveLength(1);
    jobs[0].resolve("Só o começo.");
    await settled();
    expect(jobs).toHaveLength(2);
    jobs[1].resolve("O começo e o fim.");
    await silence(3);
    expect(await ears.understand(turn()!, signal)).toBe("O começo e o fim.");
  });

  it("transcreve de novo quando a da pausa falha", async () => {
    const { ears, turn } = await open();
    await talk(10);
    await silence(3);
    jobs[0].reject(new Error("broken"));
    await silence(9);
    const text = ears.understand(turn()!, signal);
    await settled();
    expect(jobs).toHaveLength(2);
    jobs[1].resolve("Tudo bem?");
    expect(await text).toBe("Tudo bem?");
  });

  it("transcreve tudo quando a pessoa toca para terminar no meio da fala", async () => {
    const { ears, finish, turn } = await open();
    await talk(10);
    await silence(3);
    jobs[0].resolve("Só o começo e");
    await talk(5);
    finish.abort();
    await settled();
    const text = ears.understand(turn()!, signal);
    await settled();
    expect(jobs).toHaveLength(2);
    expect(jobs[1].frames).toBe(22);
    jobs[1].resolve("O começo e o fim.");
    expect(await text).toBe("O começo e o fim.");
  });

  it("usa a gravação com cancelamento de eco quando pedida (INT-01)", async () => {
    await new Promise((resolve) => setTimeout(resolve, 310));
    opened = [];
    (await openMicrophone(() => {}, true))();
    await new Promise((resolve) => setTimeout(resolve, 310));
    (await openMicrophone(() => {}))();
    expect(opened.map(({ audioSource }) => audioSource)).toEqual([7, 6]);
  });

  it("fica aberto entre os turnos e fecha com a conversa (INT-01, INT-09)", async () => {
    await new Promise((resolve) => setTimeout(resolve, 310));
    opened = [];
    stops = 0;
    const run = new AbortController();
    const ears = createEars(transcribe, () => {});
    const listen = () =>
      ears.listen({
        signal: run.signal,
        finish: new AbortController().signal,
        onSpeechStart() {},
        onNoise() {},
        keepOpen: true,
      });
    const first = listen();
    await settled();
    await talk(10);
    await silence(12);
    expect(await first).toBeInstanceOf(Int16Array);
    const second = listen();
    await settled();
    await talk(10);
    await silence(12);
    expect(await second).toBeInstanceOf(Int16Array);
    expect([opened.length, stops]).toEqual([1, 0]);
    // Also between two turns, when nobody is listening
    run.abort();
    expect(stops).toBe(1);
  });

  it("continua ouvindo, por mais longo que seja o silêncio (INT-06)", async () => {
    await new Promise((resolve) => setTimeout(resolve, 310));
    let turn: Int16Array | null | undefined;
    void createEars(transcribe, () => {})
      .listen({
        signal,
        finish: new AbortController().signal,
        onSpeechStart() {},
        onNoise() {},
      })
      .then((audio) => (turn = audio));
    await settled();
    await silence(4_000);
    expect(turn).toBeUndefined();
  });

  it("fecha quando a conversa para enquanto ele abre (INT-09)", async () => {
    let finishOpening = (_: () => void) => {};
    let closed = 0;
    const run = new AbortController();
    const turn = createEars(
      transcribe,
      () => {},
      () => new Promise((resolve) => (finishOpening = resolve)),
    ).listen({
      signal: run.signal,
      finish: new AbortController().signal,
      onSpeechStart() {},
      onNoise() {},
      keepOpen: true,
    });
    run.abort();
    finishOpening(() => closed++);
    expect(await turn).toBeNull();
    expect(closed).toBe(1);
  });

  it("não perde o que foi dito antes de estar pronto para ouvir", async () => {
    let frame = (_: Int16Array) => {};
    let ready = 0;
    const run = new AbortController();
    const ears = createEars(
      transcribe,
      () => {},
      async (onFrame) => {
        frame = onFrame;
        return () => {};
      },
    );
    const listen = () =>
      ears.listen({
        signal: run.signal,
        finish: new AbortController().signal,
        onReady: () => (ready += 1),
        onSpeechStart() {},
        onNoise() {},
        keepOpen: true,
      });
    const voice = (frames: number, sound = 9_000) => {
      // It comes and goes, as a voice does
      for (let i = 0; i < frames; i++) {
        frame(new Int16Array(FRAME).fill(i % 3 ? sound : sound / 4));
      }
    };
    const first = listen();
    await settled();
    // Opening is not enough: the sound has to be arriving
    expect(ready).toBe(0);
    voice(3, 0);
    expect(ready).toBe(1);
    voice(8);
    voice(12, 0);
    await first;
    // The next turn starts while the first is still being understood
    voice(6, 5_000);
    const second = listen();
    await settled();
    voice(4, 5_000);
    voice(12, 0);
    const turn = await second;
    const spoken = turn!.filter((sample) => sample !== 0).length;
    expect(spoken / FRAME).toBe(10);
    run.abort();
  });

  describe("desligado pela pessoa", () => {
    /** Each opening waits until the test lets it finish. */
    function setup() {
      const at = {
        openings: [] as (() => void)[],
        closed: 0,
        frame: (_: Int16Array) => {},
      };
      const run = new AbortController();
      const ears = createEars(
        transcribe,
        () => {},
        (onFrame) =>
          new Promise((resolve) => {
            at.frame = onFrame;
            at.openings.push(() => resolve(() => void at.closed++));
          }),
      );
      const listen = (signal = run.signal) =>
        ears.listen({
          signal,
          finish: new AbortController().signal,
          onSpeechStart() {},
          onNoise() {},
          keepOpen: true,
        });
      return { at, run, ears, listen };
    }
    const say = (at: { frame: (_: Int16Array) => void }, frames: number) => {
      for (let i = 0; i < frames; i++)
        at.frame(new Int16Array(1600).fill(9000));
    };

    it("para de gravar e volta na mesma escuta (INT-12, INT-13)", async () => {
      const { at, run, ears, listen } = setup();
      const turn = listen();
      at.openings[0]();
      await settled();
      ears.setMuted(true);
      expect(at.closed).toBe(1);
      ears.setMuted(false);
      expect(at.openings.length).toBe(2);
      at.openings[1]();
      await settled();
      say(at, 10);
      ears.setMuted(true);
      // What was said before still counts
      expect((await turn)?.length).toBeGreaterThan(1600);
      // The next turn does not open it
      void listen();
      await settled();
      expect([at.openings.length, at.closed]).toEqual([2, 2]);
      run.abort();
    });

    it.each([true, false])(
      "a escuta cancelada não descarta o áudio da próxima",
      async (opened) => {
        const { at, run, ears, listen } = setup();
        const first = listen();
        const previous = at.frame;
        if (opened) {
          at.openings[0]();
          await settled();
        }
        ears.setMuted(true);
        run.abort();
        ears.setMuted(false);
        const next = new AbortController();
        const second = listen(next.signal);
        previous(new Int16Array(FRAME).fill(9000));
        if (!opened) at.openings[0]();
        await first;
        await settled();
        expect(at.openings).toHaveLength(2);
        at.openings[1]();
        await settled();
        say(at, 5);
        ears.setMuted(true);
        next.abort();
        expect((await second)?.length).toBe(5 * FRAME);
        expect(at.closed).toBe(2);
      },
    );

    it("não fica gravando quando é desligado enquanto abre (INT-12)", async () => {
      const { at, run, ears, listen } = setup();
      void listen();
      ears.setMuted(true);
      at.openings[0]();
      await settled();
      expect(at.closed).toBe(1);
      ears.setMuted(false);
      expect(at.openings.length).toBe(2);
      // Off and on again before it opens: only one stays
      ears.setMuted(true);
      ears.setMuted(false);
      at.openings[1]();
      await settled();
      expect([at.openings.length, at.closed]).toEqual([2, 1]);
      run.abort();
      expect(at.closed).toBe(2);
    });
  });
});
