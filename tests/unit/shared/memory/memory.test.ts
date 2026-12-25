import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";

// ─── In-memory "disk" and Keystore that survive simulated app restarts ───

const disk = new Map<string, { key?: string; data: Map<string, string> }>();
const keychain = new Map<string, string>();
let keychainFails = false;

mock.module("react-native-mmkv", () => ({
  createMMKV: ({
    id,
    encryptionKey,
  }: {
    id: string;
    encryptionKey?: string;
  }) => {
    let file = disk.get(id);
    if (!file) {
      file = { key: encryptionKey, data: new Map() };
      disk.set(id, file);
    }
    const { data } = file;
    return {
      isEncrypted: encryptionKey !== undefined,
      contains: (key: string) => data.has(key),
      getString: (key: string) => data.get(key),
      set: (key: string, value: string) => void data.set(key, value),
      remove: (key: string) => data.delete(key),
    };
  },
}));
mock.module("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItem: (key: string) => {
    if (keychainFails) throw new Error("keystore unavailable");
    return keychain.get(key) ?? null;
  },
  setItem: (key: string, value: string) => void keychain.set(key, value),
}));
mock.module("expo-crypto", () => ({
  getRandomBytes: (n: number) => crypto.getRandomValues(new Uint8Array(n)),
}));
mock.module("react-native-get-random-values", () => ({}));

const memory = await import("../../../../shared/memory");
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

let messageCount = 0;
function say(text: string, over: Record<string, string> = {}) {
  return memory.remember({
    text,
    quote: text,
    conversationId: "origem",
    messageId: `m${++messageCount}`,
    saidAt: "2026-03-12T10:00:00.000Z",
    ...over,
  });
}
function saved(text: string, over: Record<string, string> = {}) {
  const result = say(text, over);
  if (!result.ok) throw new Error(result.reason);
  return result.memory;
}
const user = (content: string, id = "agora") => ({ id, role: "user", content });

let errorLog: ReturnType<typeof spyOn>;
beforeEach(() => {
  memory.setMemoryEnabled(true);
  memory.forgetEverything();
  errorLog = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => errorLog.mockRestore());

describe("remember", () => {
  it("keeps text, quote, date and source (MEM-02)", () => {
    const quote = "Acho que minha prova de inglês é em março";
    saved("Prova de inglês em março", { quote, messageId: "x" });
    expect(memory.listMemories()).toMatchObject([
      {
        text: "Prova de inglês em março",
        quote,
        conversationId: "origem",
        messageId: "x",
        saidAt: "2026-03-12T10:00:00.000Z",
      },
    ]);
    expect(memory.isRemembered("x")).toBe(true);
    expect(memory.isRemembered("y")).toBe(false);
  });

  it("accepts 200 characters and refuses 201 or none (MEM-03)", () => {
    expect(say("a".repeat(200)).ok).toBe(true);
    expect(say("a".repeat(201))).toEqual({ ok: false, reason: "too_long" });
    expect(say(" … ")).toEqual({ ok: false, reason: "empty" });
  });

  it("updates the date of an equal text instead of repeating it (MEM-04)", () => {
    saved("Meu avô é João.");
    const again = say("meu avo e JOAO", { saidAt: "2026-05-01T00:00:00Z" });
    expect(again).toMatchObject({ ok: true, updated: true });
    expect(memory.listMemories()).toHaveLength(1);
    expect(memory.listMemories()[0].saidAt).toBe("2026-05-01T00:00:00Z");

    say("Meu avô é João", { saidAt: "2020-01-01T00:00:00Z" });
    expect(memory.listMemories()[0].saidAt).toBe("2026-05-01T00:00:00Z");
  });

  it("refuses the memory number 1.001 (MEM-05)", () => {
    for (let i = 0; i < 1000; i++) saved(`Fato ${i}`);
    expect(say("Mais um")).toEqual({ ok: false, reason: "full" });
    expect(say("Fato 7")).toMatchObject({ ok: true, updated: true });
  }, 20_000); // It saves a thousand memories, and the PC may be busy
});

describe("recall", () => {
  const recall = (content: string, conversationId = "nova") =>
    memory.recall([user(content)], conversationId);

  it("finds what the person said in messages that left the context", () => {
    const { id } = saved("Minha prova de inglês é em março", {
      messageId: "1",
    });
    const messages = [
      user("minha prova de inglês é em março", "1"),
      { id: "2", role: "assistant", content: "Certo." },
      user("quando é minha prova de inglês?", "3"),
    ];
    expect(memory.recall(messages, "a").memoryIds).toEqual([]);
    expect(memory.recall(messages, "a", 2).memoryIds).toEqual([id]);
  });

  it("adds the date and the text next to the last message (MEM-11, MEM-12)", () => {
    const { id } = saved("Minha prova de inglês é em março");
    const messages = [
      { id: "s", role: "system", content: "Seja breve." },
      user("oi", "1"),
      { id: "2", role: "assistant", content: "Oi!" },
      user("quando é minha prova de inglês?"),
    ];
    const original = structuredClone(messages);
    const result = memory.recall(messages, "nova");

    expect(result.memoryIds).toEqual([id]);
    expect(result.messages.slice(0, 3)).toEqual(original.slice(0, 3));
    expect(result.messages[3].content).toBe(
      "O que a pessoa já contou. Ignore se não ajudar:\n" +
        "- 12/03/2026: Minha prova de inglês é em março\n\n" +
        "quando é minha prova de inglês?",
    );
    expect(messages).toEqual(original); // MEM-13
  });

  it("sends the prompt as it is when nothing is related (MEM-09)", () => {
    saved("Minha prova de inglês é em março");
    expect(recall("me conta uma piada")).toEqual({
      messages: [user("me conta uma piada")],
      memoryIds: [],
    });
  });

  it("carries at most 3 memories (MEM-08)", () => {
    for (let i = 0; i < 6; i++) saved(`Prova ${i}`);
    expect(recall("prova").memoryIds).toHaveLength(3);
  });

  it("stays inside 120 tokens (MEM-08)", () => {
    for (let i = 0; i < 6; i++) saved(`Prova ${i} ${"x".repeat(180)}`);
    const { messages, memoryIds } = recall("prova");
    expect(memoryIds).toHaveLength(1);
    expect(messages[0].content.length).toBeLessThan(120 * 3 + 10);
  });

  it("shows contradicting memories from the most recent (MEM-47)", () => {
    saved("Moro em Recife", { saidAt: "2020-01-01T00:00:00Z" });
    saved("Moro em Natal", { saidAt: "2026-01-01T00:00:00Z" });
    const text = recall("onde eu moro?").messages[0].content;
    expect(text.indexOf("Natal")).toBeLessThan(text.indexOf("Recife"));
    expect(text).toContain("Recife");
  });

  it("leaves out what is already in the prompt (MEM-14)", () => {
    saved("Minha prova é em março", { messageId: "1" });
    const prompt = [user("Minha prova é em março", "1"), user("e a prova?")];
    expect(memory.recall(prompt, "origem").memoryIds).toEqual([]);
  });

  it("does not search while off, and keeps what exists (MEM-25)", () => {
    saved("Minha prova é em março");
    memory.setMemoryEnabled(false);
    expect(memory.getMemoryStatus()).toBe("off");
    expect(recall("prova").memoryIds).toEqual([]);
    expect(say("Outra coisa")).toEqual({ ok: false, reason: "disabled" });
    expect(
      memory.suggest(["prova"], "c", [
        { id: "1", content: "prova", createdAt: "2026-01-01" },
      ]),
    ).toBe(0);
    expect(memory.listMemories()).toHaveLength(1);
  });

  it("answers without memories when recall fails, logging no text (MEM-16)", () => {
    saved("Um segredo sobre a prova");
    const broken = [{ id: "1", role: "user", content: null as never }];
    expect(memory.recall(broken, "c")).toEqual({
      messages: broken,
      memoryIds: [],
    });
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("segredo");
  });
});

describe("pinned memories", () => {
  it("open every prompt, joined to the system message (MEM-42)", () => {
    const { id } = saved("Quero ler mais");
    expect(memory.setPinned(id, true).ok).toBe(true);

    const alone = memory.recall([user("ideia para a noite?")], "c");
    expect(alone.memoryIds).toEqual([id]);
    expect(alone.messages[0].role).toBe("system");
    expect(alone.messages[0].content).toContain("Quero ler mais");
    expect(alone.messages[1]).toEqual(user("ideia para a noite?"));

    const joined = memory.recall(
      [{ role: "system", content: "Seja breve." }, user("oi")],
      "c",
    );
    expect(joined.messages).toHaveLength(2);
    expect(joined.messages[0].content).toStartWith("Seja breve.");
  });

  it("refuse what passes 80 tokens, also when corrected (MEM-43)", () => {
    const first = saved("a".repeat(150));
    const second = saved("b".repeat(150));
    expect(memory.setPinned(first.id, true).ok).toBe(true);
    expect(memory.setPinned(second.id, true)).toEqual({
      ok: false,
      reason: "pinned_full",
    });
    const short = saved("Oi eu");
    expect(memory.setPinned(short.id, true).ok).toBe(true);
    expect(memory.correctMemory(short.id, "c".repeat(150))).toEqual({
      ok: false,
      reason: "pinned_full",
    });
  });
});

describe("correct and forget", () => {
  it("uses the new text and keeps the quote (MEM-20)", () => {
    const { id } = saved("Minha prova é em março");
    memory.recall([user("prova")], "nova");
    const forgotten: string[][] = [];
    const stop = memory.onMemoryForgotten((ids) => forgotten.push(ids));

    expect(memory.correctMemory(id, "Minha prova é em abril").ok).toBe(true);
    stop();
    expect(forgotten).toEqual([["nova"]]);
    const { content } = memory.recall([user("prova")], "nova").messages[0];
    expect(content).toContain("abril");
    expect(content).not.toContain("março");
    expect(memory.listMemories()[0].quote).toBe("Minha prova é em março");
  });

  it("does not correct into a copy of another memory", () => {
    saved("Moro em Natal");
    const { id } = saved("Moro em Recife");
    expect(memory.correctMemory(id, "moro em natal")).toEqual({
      ok: false,
      reason: "duplicate",
    });
  });

  it("tells which conversations carried a forgotten memory (MEM-21)", () => {
    const { id } = saved("Minha prova é em março");
    memory.recall([user("prova")], "b");
    memory.recall([user("prova")], "b");
    memory.recall([user("prova")], "c");
    const forgotten: string[][] = [];
    const stop = memory.onMemoryForgotten((ids) => forgotten.push(ids));
    memory.forgetMemory(id);
    stop();
    expect(forgotten).toEqual([["b", "c"]]);
    expect(memory.recall([user("prova")], "d").memoryIds).toEqual([]);
  });

  it("forgets what came from a conversation, and only that (MEM-23)", () => {
    saved("Um", { conversationId: "a" });
    saved("Dois", { conversationId: "a" });
    saved("Três", { conversationId: "b" });
    const message = { id: "1", content: "Quatro", createdAt: "2026-01-01" };
    memory.suggest(["Quatro"], "a", [message]);

    expect(memory.countFromConversation("a")).toBe(2);
    expect(memory.forgetConversation("a")).toBe(2);
    expect(memory.listMemories().map(({ text }) => text)).toEqual(["Três"]);
    expect(memory.listSuggestions()).toEqual([]);
  });

  it("leaves no text on disk after forgetting everything (MEM-24)", async () => {
    saved("Um segredo");
    memory.suggest(["outro segredo"], "a", [
      { id: "1", content: "outro segredo", createdAt: "2026-01-01" },
    ]);
    await settle();
    const contents = () =>
      [...disk.values()].flatMap(({ data }) => [...data.values()]).join();
    expect(contents()).toContain("Um segredo");
    memory.forgetEverything();
    await settle();
    expect(contents()).not.toContain("segredo");
  });

  it("esquece também os assuntos já usados nas chamadas (PRO-02)", async () => {
    const { default: state$ } = await import("@/database/memory");
    state$.openings.set([{ kind: "goal", item: "ler", at: 1 }]);
    state$.nudges.set({ since: 1, answered: 1, ignored: 0, cut: 0 });
    memory.forgetEverything();
    expect(state$.openings.peek()).toEqual([]);
    expect(state$.nudges.peek()).toBeUndefined();
  });
});

describe("suggestions", () => {
  const messages = [
    {
      id: "1",
      content: "Oi! Vou me casar em outubro, sabia?",
      createdAt: "2026-02-01",
    },
  ];
  const offer = (...excerpts: string[]) =>
    memory.suggest(excerpts, "a", messages);

  it("drops what the person did not write word for word (MEM-34)", () => {
    expect(offer("Vou me casar em outubro", "Vai casar em outubro")).toBe(1);
    expect(memory.listSuggestions()).toMatchObject([
      {
        quote: "Vou me casar em outubro",
        messageId: "1",
        saidAt: "2026-02-01",
      },
    ]);
  });

  it("are only used after a yes (MEM-39)", () => {
    offer("Vou me casar em outubro");
    expect(memory.recall([user("vou casar?")], "b").memoryIds).toEqual([]);
    const [{ id }] = memory.listSuggestions();
    expect(memory.acceptSuggestion(id, "Caso em outubro").ok).toBe(true);
    expect(memory.listSuggestions()).toEqual([]);
    expect(memory.listMemories()).toMatchObject([
      { text: "Caso em outubro", quote: "Vou me casar em outubro" },
    ]);
  });

  it("stay waiting when the adjusted text is refused", () => {
    offer("Vou me casar em outubro");
    const [{ id }] = memory.listSuggestions();
    expect(memory.acceptSuggestion(id, "x".repeat(201)).ok).toBe(false);
    expect(memory.listSuggestions()).toHaveLength(1);
  });

  it("are not made again after a no, nor while waiting (MEM-38)", async () => {
    offer("Vou me casar em outubro");
    expect(offer("Vou me casar em outubro")).toBe(0);
    memory.refuseSuggestion(memory.listSuggestions()[0].id);
    expect(offer("Vou me casar em outubro")).toBe(0);
    await settle();
    const contents = [...disk.values()].flatMap(({ data }) => [
      ...data.values(),
    ]);
    expect(contents.join()).not.toContain("casar");
  });

  it("stop at 10 without an answer (MEM-40)", () => {
    const many = Array.from({ length: 12 }, (_, i) => `fato numero ${i}x`);
    const message = {
      id: "1",
      content: many.join(". "),
      createdAt: "2026-01-01",
    };
    expect(memory.suggest(many, "a", [message])).toBe(10);
  });
});

describe("dates that come as objects from the chat storage", () => {
  const date = (iso: string) => new Date(iso) as unknown as string;

  it("saves and suggests them as text", () => {
    const { saidAt } = saved("Tenho aula de violão", {
      saidAt: date("2026-03-14T10:00:00.000Z"),
    });
    memory.suggest(["quero ler mais"], "c", [
      {
        id: "s",
        content: "quero ler mais",
        createdAt: date("2026-03-15T10:00:00.000Z"),
      },
    ]);
    expect(saidAt).toBe("2026-03-14T10:00:00.000Z");
    expect(memory.listSuggestions()[0].saidAt).toBe("2026-03-15T10:00:00.000Z");
  });
});

describe("storage", () => {
  let launches = 0;
  const launch = () =>
    import(`../../../../database/memory/index.ts?l=${++launches}`);

  it("is encrypted and survives a restart (MEM-01, MEM-27)", async () => {
    saved("Minha prova de inglês é em março");
    await settle();
    const holders = [...disk.values()].filter(({ data }) =>
      [...data.values()].join().includes("inglês"),
    );
    expect(holders.map(({ key }) => key?.length)).toEqual([32]);
    const { default: state$ } = await launch();
    expect(Object.values(state$.items.get())).toMatchObject([
      { text: "Minha prova de inglês é em março" },
    ]);
  });

  it("reads dates back as text after a restart", async () => {
    saved("Tenho aula de violão", { saidAt: "2026-03-14T10:00:00.000Z" });
    memory.suggest(["quero ler mais"], "c", [
      {
        id: "s",
        content: "quero ler mais",
        createdAt: "2026-03-15T10:00:00.000Z",
      },
    ]);
    await settle();
    const { default: state$ } = await launch();
    const { items, suggestions } = state$.get();
    const dates = [...Object.values(items), ...Object.values(suggestions)].map(
      (entry) => (entry as { saidAt: unknown }).saidAt,
    );
    expect(dates).toEqual([
      "2026-03-14T10:00:00.000Z",
      "2026-03-15T10:00:00.000Z",
    ]);
  });

  it("is off, writing nothing, without encryption (MEM-28)", async () => {
    keychainFails = true;
    const files = disk.size;
    const { default: state$, isMemoryAvailable } = await launch();
    keychainFails = false;
    expect(isMemoryAvailable).toBe(false);
    state$.refused.set(["x"]);
    await settle();
    expect(disk.size).toBe(files);
  });
});
