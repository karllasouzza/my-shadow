import type {
  ToolDefinitionForEngine,
  ToolResultForEngine,
} from "@/shared/ai/text-generation";
import {
  createFileTools,
  DOCUMENT_TOOLS,
  documentTools,
  getToolEngine,
  webSearchDefinition,
} from "@/shared/ai/tools";
import { requestConsent } from "@/shared/ai/tools/consent";
import { deviceFiles, hasFileAccess } from "@/shared/device-files";
import { areDocumentsAvailable, listDocumentsFrom } from "@/shared/documents";
import { normalize } from "@/shared/memory/text";
import { getNetworkStateAsync } from "expo-network";

/** Without internet there is nothing to ask the person about. */
async function isOnline(): Promise<boolean> {
  try {
    return (await getNetworkStateAsync()).isConnected !== false;
  } catch {
    return true;
  }
}

const toolEngine = getToolEngine();
toolEngine.register({ ...webSearchDefinition, isAvailable: isOnline });
if (deviceFiles) {
  for (const tool of createFileTools(deviceFiles, hasFileAccess)) {
    toolEngine.register(tool);
  }
}
if (areDocumentsAvailable) {
  for (const tool of documentTools) toolEngine.register(tool);
}

/** Subjects of a text to keep, in words without accents. */
const DOCUMENT_WORDS =
  /\b(documentos?|caderno|anot\w+|notas?|resum\w+|historias?|contos?|capitulos?|textos?|rascunhos?|roteiros?|listas?|cartas?|diario|escrev\w+)\b/;

interface PromptMessage {
  role: string;
  content: string;
}

/**
 * The tools to offer in this conversation. Their descriptions take space in
 * the context and time to read, so the ones for documents wait for the subject.
 * After that they stay, because a change makes the model read everything again.
 */
export function chatTools(
  conversationId: string,
  messages: readonly PromptMessage[],
): ToolDefinitionForEngine[] {
  const usesDocuments =
    listDocumentsFrom(conversationId).length > 0 ||
    messages.some(
      ({ role, content }) =>
        role === "user" && DOCUMENT_WORDS.test(normalize(content)),
    );
  return toolEngine
    .getEnabled()
    .filter(({ name }) => usesDocuments || !DOCUMENT_TOOLS.includes(name))
    .map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema,
    }));
}

export async function runChatTool(
  conversationId: string,
  name: string,
  params: Record<string, unknown>,
): Promise<ToolResultForEngine> {
  const result = await toolEngine.execute(name, params, {
    conversationId,
    requestConsent,
  });
  return result.ok
    ? { success: true, data: result.data }
    : {
        success: false,
        error: result.error.message,
        errorCode: result.error.code,
      };
}
