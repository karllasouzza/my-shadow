import type { Message, TextEngine } from "@/shared/ai/text-generation";
import { describe, expect, it, mock } from "bun:test";
// @ts-expect-error react-dom ships no types and is only used by tests
import { renderToStaticMarkup } from "react-dom/server";

let androidPackage = "com.myshadow.app";
mock.module("@/database/chat", () => {
  throw new Error("the measurement must not read real conversations");
});
mock.module("expo-constants", () => ({
  default: {
    get expoConfig() {
      return { android: { package: androidPackage } };
    },
  },
}));
mock.module("expo-router", () => ({
  Redirect: ({ href }: { href: string }) => <a href={href} />,
  useLocalSearchParams: () => ({}),
}));
mock.module("react-native", () => ({
  View: ({ children }: { children: unknown }) => (
    <div>{children as string}</div>
  ),
}));
mock.module("@/components/ui/text", () => ({
  Text: ({ children }: { children: unknown }) => <p>{children as string}</p>,
}));
mock.module("expo-file-system", () => ({ File: class {} }));
mock.module("@/shared/ai/text-generation", () => ({ getTextEngine() {} }));
mock.module("@/shared/ai/tools", () => ({ webSearchDefinition: {} }));
mock.module("@/components/cat/cat-canvas", () => ({ CatCanvas() {} }));
// The voice step needs the native models of the phone
mock.module("@/features/perf/voice-scenarios", () => ({
  runStories() {},
  runTalkOver: async () => {},
  runRecordings: async () => {},
  runVoice() {},
}));

const { runChecks, runReopened, runSession } =
  await import("@/features/perf/scenarios");
const { all } = await import("@/features/perf/conversation");
const { default: PerfRoute } = await import("@/app/perf");
type PerfEvent = import("@/features/perf/scenarios").PerfEvent;

/** Answers "resposta" after 100 ms of reading and 200 ms of writing. */
function fakeEngine() {
  const sent: string[] = [];
  const engine = {
    getContext: () => ({ tokenize: async () => ({ tokens: [1, 2, 3] }) }),
    persistCache: async () => {},
    forgetConversation: async () => {},
    generate: async (
      messages: Message[],
      options: Parameters<TextEngine["generate"]>[1],
    ) => {
      sent.push(...messages.map((m) => m.content));
      const output = {
        text: "resposta",
        toolCalls: [],
        reasoning: null,
        timings: {
          promptTokens: 10,
          cachedTokens: 90,
          generatedTokens: 5,
          totalMs: 300,
          tokensPerSecond: 25,
          timeToFirstToken: 100,
        },
      };
      options.onEvent?.({ type: "text", token: "resposta" });
      options.onEvent?.({ type: "done", output });
      return { success: true, data: output };
    },
  };
  return { sent, engine: engine as unknown as TextEngine };
}

async function runAll() {
  const events: PerfEvent[] = [];
  const { sent, engine } = fakeEngine();
  const run = {
    engine,
    tools: [],
    emit: (event: PerfEvent) => void events.push(event),
    pause: async () => {},
  };
  await runSession(run);
  await runReopened(run);
  await runChecks(run);
  return { sent, events };
}

describe("perf", () => {
  it("usa só conversas fictícias", async () => {
    const { sent } = await runAll();
    const invented = [...all.map((m) => m.content), "resposta"].concat([
      "Claro.",
      "Certo.",
      "Pronto.",
    ]);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.filter((content) => !invented.includes(content))).toEqual([]);
  });

  it("mede os quatro cenários e separa o tempo do motor", async () => {
    const { events } = await runAll();
    const ends = events.filter((event) => event.event === "end");
    expect(ends.map((event) => event.scenario)).toEqual([
      "primeira mensagem",
      "conversa longa sem cache",
      "turno seguinte",
      "turno seguinte após uma pausa",
      "segunda volta de ferramenta",
      "volta após reabrir",
    ]);
    expect(ends[0]).toMatchObject({
      nativeFirstTokenMs: 100,
      nativeTotalMs: 300,
      cachedTokens: 90,
    });
  });

  it("só abre na versão de teste", () => {
    expect(renderToStaticMarkup(<PerfRoute />)).toBe('<a href="/"></a>');
    androidPackage = "com.myshadow.app.perf";
    expect(renderToStaticMarkup(<PerfRoute />)).toContain("Medindo");
  });
});
