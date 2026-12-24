import type {
  CompletionTimings,
  GenerateOptions,
  Message,
  TextEngine,
  ToolDefinitionForEngine,
} from "@/shared/ai/text-generation";
import * as text from "./conversation";

export interface Measurement {
  scenario: string;
  /** From the request to the first token, as the user perceives it. */
  firstTokenMs: number;
  /** Part of firstTokenMs spent reading the prompt in the native engine. */
  nativeFirstTokenMs: number;
  totalMs: number;
  nativeTotalMs: number;
  cachedTokens: number;
  promptTokens: number;
  generatedTokens: number;
  tokensPerSecond: number;
  /** The answer to an invented question, to notice when it goes wrong. */
  text: string;
}

export type PerfEvent =
  | { event: "start"; scenario: string }
  | ({ event: "end" } & Measurement)
  | { event: "check"; name: string; value: Record<string, unknown> }
  | { event: "loaded"; ms: number; config: unknown }
  | { event: "done" }
  | { event: "error"; message: string };

export type Emit = (event: PerfEvent) => void;

interface Run {
  engine: TextEngine;
  emit: Emit;
  tools: readonly ToolDefinitionForEngine[];
  /** Time for the script to read memory and temperature. */
  pause: () => Promise<void>;
}

const LONG = "perf-long";
const REPLY_TOKENS = 96;
/** The engine starts preparing after 1 second and needs about 1 more. */
const PREPARING_MS = 1300;
const reply = (content: string): Message => ({ role: "assistant", content });

async function ask(
  engine: TextEngine,
  messages: readonly Message[],
  options: GenerateOptions = {},
) {
  const start = performance.now();
  let firstTokenMs = 0;
  let waitedMs = 0;
  const timings: CompletionTimings[] = [];
  const result = await engine.generate(messages, {
    temperature: 0,
    maxTokens: REPLY_TOKENS,
    ...options,
    onEvent: (event) => {
      if (event.type === "text") firstTokenMs ||= performance.now() - start;
      if (event.type === "context") waitedMs ||= performance.now() - start;
      if (event.type === "context" && event.cutMessages > 0) {
        throw new Error("The context is too small for this measurement");
      }
      if (event.type === "done" && event.output.timings) {
        timings.push(event.output.timings);
      }
      options.onEvent?.(event);
    },
  });
  if (!result.success) {
    const { code, message, cause } = result.error;
    throw new Error(`${code}: ${message} (${String(cause)})`);
  }
  const totalMs = performance.now() - start;
  return { text: result.data.text, timings, firstTokenMs, waitedMs, totalMs };
}

type Answer = Awaited<ReturnType<typeof ask>>;

/** The last answer, the new message and 32 tokens of formatting. */
async function limitFor(engine: TextEngine, last: Answer, message: Message) {
  const { tokens } = await engine.getContext()!.tokenize(message.content);
  return last.timings[0].generatedTokens + tokens.length + 32;
}

function toMeasurement(scenario: string, answer: Answer): Measurement {
  const last = answer.timings.at(-1)!;
  const generationMs = (t: CompletionTimings) =>
    t.tokensPerSecond ? (t.generatedTokens / t.tokensPerSecond) * 1000 : 0;
  // With a tool there are two requests, and only the second one is measured
  const firstTokenMs =
    answer.timings.length > 1 ? last.timeToFirstToken : answer.firstTokenMs;
  return {
    scenario,
    firstTokenMs: Math.round(firstTokenMs),
    nativeFirstTokenMs: Math.round(last.totalMs - generationMs(last)),
    totalMs: Math.round(answer.totalMs),
    nativeTotalMs: Math.round(
      answer.timings.reduce((total, t) => total + t.totalMs, 0),
    ),
    cachedTokens: last.cachedTokens ?? 0,
    promptTokens: last.promptTokens,
    generatedTokens: last.generatedTokens,
    tokensPerSecond: last.tokensPerSecond,
    text: answer.text.slice(0, 500),
  };
}

async function measure(
  { emit, pause }: Run,
  scenario: string,
  run: () => Promise<Answer>,
): Promise<Answer> {
  emit({ event: "start", scenario });
  await pause();
  const answer = await run();
  emit({ event: "end", ...toMeasurement(scenario, answer) });
  await pause();
  return answer;
}

/** Everything that happens before the app is closed. */
export async function runSession(run: Run): Promise<void> {
  const { engine, emit } = run;
  // Leftovers of the previous round would hide the cost of a cold start
  for (const id of ["perf-short", LONG, "perf-tool"]) {
    await engine.forgetConversation(id);
  }
  await measure(run, "primeira mensagem", () =>
    ask(engine, [text.shortQuestion], { conversationId: "perf-short" }),
  );
  const conversation = [...text.history, text.longQuestion];
  const options = { conversationId: LONG };
  const first = await measure(run, "conversa longa sem cache", () =>
    ask(engine, conversation, options),
  );
  // Asks again before each one, to control the time between answer and message
  const answerAgain = async () => {
    const { text: answer } = await ask(engine, conversation, options);
    return [...conversation, reply(answer), text.nextQuestion];
  };
  await measure(run, "turno seguinte", async () =>
    ask(engine, await answerAgain(), options),
  );
  const next = await answerAgain();
  await run.pause();
  await measure(run, "turno seguinte após uma pausa", () =>
    ask(engine, next, options),
  );
  emit({
    event: "check",
    name: "turno seguinte",
    value: { limit: await limitFor(engine, first, text.nextQuestion) },
  });
  await engine.persistCache();
  await measureTool(run);
}

async function measureTool(run: Run): Promise<void> {
  const { engine, emit } = run;
  const calls: string[] = [];
  const answer = await measure(run, "segunda volta de ferramenta", () =>
    ask(engine, [text.searchQuestion], {
      conversationId: "perf-tool",
      maxTokens: 256,
      tools: run.tools,
      onToolCall: async (name) => {
        calls.push(name);
        return { success: true, data: text.searchResult };
      },
    }),
  );
  emit({
    event: "check",
    name: "ferramenta",
    value: {
      calls: calls.length,
      firstPromptTokens:
        answer.timings[0].promptTokens + (answer.timings[0].cachedTokens ?? 0),
      secondCachedTokens:
        answer.timings.length > 1 ? answer.timings.at(-1)!.cachedTokens : 0,
    },
  });
}

/** After the app was closed, continues the conversation from the file. */
export async function runReopened(run: Run): Promise<void> {
  await measure(run, "volta após reabrir", () =>
    ask(
      run.engine,
      [
        ...text.history,
        text.longQuestion,
        reply("Claro."),
        text.afterReopening,
      ],
      { conversationId: LONG },
    ),
  );
}

/** What must stay correct, not only fast. Needs to run only once. */
export async function runChecks({ engine, emit }: Run): Promise<void> {
  const short = { maxTokens: 32 };
  const conversationId = "perf-check";
  const question = [...text.history.slice(0, 2), text.longQuestion];

  const askTwice = async (between = async () => {}) => {
    await ask(engine, question, { ...short, conversationId });
    await between();
    const messages = [...question, reply("Certo."), text.nextQuestion];
    return ask(engine, messages, { ...short, conversationId });
  };

  const first = await ask(engine, question, { ...short, conversationId });
  const again = await ask(engine, question, { ...short, conversationId });
  emit({ event: "check", name: "repetir", value: { ...again.timings[0] } });

  const next = [...question, reply(first.text), text.nextQuestion];
  const thinking = await ask(engine, next, {
    ...short,
    conversationId,
    enableThinking: true,
  });
  emit({
    event: "check",
    name: "raciocínio",
    value: {
      ...thinking.timings[0],
      limit: await limitFor(engine, first, text.nextQuestion),
    },
  });

  await ask(engine, question, { ...short, maxTokens: 96, conversationId });
  await new Promise((resolve) => setTimeout(resolve, PREPARING_MS));
  const interrupting = await ask(engine, next, { ...short, conversationId });
  emit({
    event: "check",
    name: "interromper a preparação",
    value: {
      delayMs: Math.round(interrupting.waitedMs),
      // Without the preparation only the question would be in the cache
      preparedTokens:
        interrupting.timings[0].cachedTokens! - again.timings[0].cachedTokens!,
    },
  });

  await engine.forgetConversation(conversationId);
  const withoutCancelling = await askTwice();
  await engine.forgetConversation(conversationId);
  let cancelledWith = "";
  const afterCancelling = await askTwice(async () => {
    const abort = new AbortController();
    const cancelled = await engine.generate(
      [...question, reply("Pronto."), text.shortQuestion],
      {
        temperature: 0,
        conversationId,
        abortSignal: abort.signal,
        onEvent: (event) => event.type === "text" && abort.abort(),
      },
    );
    if (!cancelled.success) cancelledWith = cancelled.error.code;
  });
  emit({
    event: "check",
    name: "texto após cancelar",
    value: {
      cancelledWith,
      equal: withoutCancelling.text === afterCancelling.text,
      cachedTokens: afterCancelling.timings[0].cachedTokens,
      without: withoutCancelling.text,
      after: afterCancelling.text,
    },
  });
  await engine.forgetConversation(conversationId);
}
