/** Escreve as ferramentas do chat em JSON, para testar modelos fora do app. */
import { mock } from "bun:test";

// O armazenamento criptografado só existe no celular.
mock.module("@/database/documents", () => ({
  default: {},
  areDocumentsAvailable: true,
  removeDocument: () => {},
  saveDocument: () => {},
}));
mock.module("@/shared/random-id", () => ({ generateUUID: () => "" }));

const { createFileTools } = await import("@/shared/ai/tools/handlers/device-files");
const { documentTools } = await import("@/shared/ai/tools/handlers/documents");
const { webSearchDefinition } = await import("@/shared/ai/tools/handlers/web-search");

const tools = [
  webSearchDefinition,
  ...createFileTools(
    {
      list: async () => [],
      readText: async () => ({ text: "", truncated: false }),
    },
    () => true,
  ),
  ...documentTools,
];
console.log(
  JSON.stringify(
    tools.map(({ name, description, inputSchema }) => ({
      type: "function",
      function: { name, description, parameters: inputSchema },
    })),
    null,
    1,
  ),
);
