/** From the user's action down to the files, with the real engine and store. */
import { observable } from "@legendapp/state";
import { beforeEach, describe, expect, it, mock } from "bun:test";
import fs from "node:fs";
import path from "node:path";
// @ts-expect-error react-dom ships no types and is only used by tests
import { renderToStaticMarkup } from "react-dom/server";
import * as fileSystem from "../../../../helpers/file-system";

const { cacheRoot } = fileSystem;
const GB = 1024 ** 3;
let clears = 0;
let toolCalls: object[] = [];
let documentsInConversation = 0;
const chatState$ = observable({
  conversations: {} as Record<string, { id: string }>,
});

mock.module("react-native", () => ({ Platform: { OS: "android" } }));
mock.module("sonner-native", () => ({ toast: { success() {}, error() {} } }));
mock.module("@/database/chat", () => ({ default: chatState$ }));
mock.module("@/shared/ai/log", () => ({
  aiDebug() {},
  aiInfo() {},
  aiWarn() {},
  aiError() {},
}));
mock.module("@/shared/memory", () => ({ forgetConversation() {} }));
mock.module("@/shared/documents", () => ({
  deleteDocument() {},
  deleteDocumentsFrom: () => documentsInConversation,
}));
mock.module("@/shared/random-id", () => ({ generateUUID: () => "0" }));
mock.module("@/shared/device", () => ({
  readDevice: async () => ({
    usableMemory: 16 * GB,
    availableMemory: 8 * GB,
    cpuFrequencies: [],
    hasGPU: false,
    isIOS: false,
  }),
}));
mock.module("expo-file-system", () => fileSystem);
mock.module("expo-file-system/legacy", () => ({
  documentDirectory: "file:///documents/",
  getInfoAsync: async () => ({ exists: false }),
}));
mock.module("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: async (_: string, text: string) =>
    new Bun.CryptoHasher("sha256").update(text).digest("hex"),
}));
mock.module("@/modules/ai-native", () => ({
  fileVault: {
    encryptFile: async (source: string, target: string) =>
      fs.copyFileSync(source, target),
  },
}));
mock.module("llama.rn", () => ({
  BuildInfo: { number: "1", commit: "a" },
  loadLlamaModelInfo: async () => ({}),
  initLlama: async () => ({
    model: { chatTemplates: { jinja: { defaultCaps: { tools: true } } } },
    getFormattedChat: async () => ({ prompt: "Oi" }),
    tokenize: async () => ({ tokens: [1] }),
    completion: async () => ({
      tokens_cached: 1000,
      tool_calls: toolCalls.splice(0),
    }),
    stopCompletion: async () => {},
    clearCache: async () => void clears++,
    release: async () => {},
    saveSession: async (file: string) => {
      fs.writeFileSync(file, "tokens");
      return 1000;
    },
  }),
}));

const { getTextEngine } = await import("@/shared/ai/text-generation");
const { useHistory } =
  await import("@/features/history/view-model/use-history");
const { removeDocument } =
  await import("@/features/documents/utils/remove-document");
const { removeDownloadedModel } = await import("@/shared/ai/models/downloads");

const engine = getTextEngine();
const ask = (conversationId: string) =>
  engine.generate([{ role: "user", content: "Oi" }], { conversationId });
const saved = () =>
  fs
    .readdirSync(cacheRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.basename(entry.parentPath));

function deleteFromHistory(id: string) {
  let history!: ReturnType<typeof useHistory>;
  const Screen = () => {
    history = useHistory();
    return null;
  };
  renderToStaticMarkup(<Screen />);
  expect(history.deleteConversation(id)).toBe(true);
}

describe("context-cache", () => {
  beforeEach(async () => {
    await engine.unloadModel();
    fs.rmSync(cacheRoot, { recursive: true, force: true });
    fs.mkdirSync(cacheRoot);
    chatState$.conversations.set({ a: { id: "a" }, b: { id: "b" } });
    await engine.loadModel("m1", "/m1.gguf", GB);
  });

  it("apaga com a conversa", async () => {
    await ask("a");
    await ask("b"); // saves a; b is in memory
    await engine.persistCache();
    expect(saved()).toEqual(["m1", "m1"]);

    clears = 0;
    documentsInConversation = 0;
    deleteFromHistory("a");
    await engine.persistCache(); // waits for the deletion
    expect(saved()).toEqual(["m1"]);
    expect(clears).toBe(0);

    deleteFromHistory("b");
    await engine.persistCache();
    expect(saved()).toEqual([]);
    expect(clears).toBe(1);

    await engine.unloadModel();
    expect(saved()).toEqual([]);
  });

  it("apaga com um documento, que qualquer conversa pode ter lido", async () => {
    await ask("a");
    await ask("b");
    await engine.persistCache();
    expect(saved()).toEqual(["m1", "m1"]);

    removeDocument("d");
    await engine.persistCache(); // waits for the deletion
    expect(saved()).toEqual([]);

    // The conversations go on, and are saved again
    await ask("a");
    await engine.persistCache();
    expect(saved()).toEqual(["m1"]);
  });

  it("apaga o que outra conversa leu dos documentos de uma conversa apagada", async () => {
    await ask("a");
    await ask("b");
    documentsInConversation = 1;
    deleteFromHistory("a");
    documentsInConversation = 0;
    await engine.persistCache();
    expect(saved()).toEqual([]);
  });

  it("apaga a conversa que está usando uma ferramenta", async () => {
    toolCalls = [{ id: "1", function: { name: "busca", arguments: "{}" } }];
    let calls = 0;
    await engine.generate([{ role: "user", content: "Oi" }], {
      conversationId: "a",
      tools: [{ name: "busca", description: "", inputSchema: {} as never }],
      onToolCall: async () => {
        calls++;
        deleteFromHistory("a");
        return { success: true, data: "ok" };
      },
    });
    expect(calls).toBe(1);
    await engine.persistCache();
    await engine.unloadModel();
    expect(saved()).toEqual([]);
  });

  it("apaga com o modelo", async () => {
    await ask("a");
    await engine.loadModel("m2", "/m2.gguf", GB);
    await ask("a");
    await engine.persistCache();
    expect(saved().sort()).toEqual(["m1", "m2"]);

    expect((await removeDownloadedModel("m2")).success).toBe(true);
    expect(saved()).toEqual(["m1"]);
    expect(engine.getState().isLoaded).toBe(false);
  });
});
