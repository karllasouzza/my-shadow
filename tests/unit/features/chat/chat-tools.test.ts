import { beforeEach, expect, mock, test } from "bun:test";

let documents: unknown[] = [];
const execute = mock(async () => ({ ok: true, data: 1 }));
const registered: { name: string }[] = [];

mock.module("expo-network", () => ({ getNetworkStateAsync: async () => ({}) }));
mock.module("@/shared/ai/tools/consent", () => ({ requestConsent: () => {} }));
mock.module("@/shared/device-files", () => ({
  deviceFiles: null,
  hasFileAccess: () => false,
}));
mock.module("@/shared/documents", () => ({
  areDocumentsAvailable: true,
  listDocumentsFrom: () => documents,
}));
mock.module("@/shared/ai/tools", () => ({
  createFileTools: () => [],
  DOCUMENT_TOOLS: ["write_document"],
  documentTools: [{ name: "write_document" }],
  webSearchDefinition: { name: "web_search" },
  getToolEngine: () => ({
    register: (tool: { name: string }) => registered.push(tool),
    getEnabled: () => registered,
    execute,
  }),
}));

const { chatTools, runChatTool } =
  await import("@/features/chat/model/chat-tools");

const offered = (...said: string[]) =>
  chatTools(
    "c1",
    said.map((content) => ({ role: "user", content })),
  ).map(({ name }) => name);

beforeEach(() => {
  documents = [];
});

test("as ferramentas de documentos esperam o assunto e depois ficam", () => {
  expect(offered("oi, tudo bem?")).toEqual(["web_search"]);
  expect(offered("Escreva uma história", "obrigada")).toEqual([
    "web_search",
    "write_document",
  ]);
});

test("uma conversa que já tem documento continua com as ferramentas", () => {
  documents = [{}];
  expect(offered("e agora?")).toContain("write_document");
});

test("a ferramenta sabe de qual conversa veio o pedido", async () => {
  await runChatTool("c1", "write_document", { title: "a" });
  expect(execute).toHaveBeenCalledWith(
    "write_document",
    { title: "a" },
    expect.objectContaining({ conversationId: "c1" }),
  );
});
