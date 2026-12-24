import type { ChatMessage } from "@/database/chat/types";
import type {
  ToolDefinitionForEngine,
  ToolResultForEngine,
} from "@/shared/ai/text-generation";
import {
  createFileTools,
  getToolEngine,
  webSearchDefinition,
} from "@/shared/ai/tools";
import { requestConsent } from "@/shared/ai/tools/consent";
import { deviceFiles, hasFileAccess } from "@/shared/device-files";
import { getNetworkStateAsync } from "expo-network";
import { wantsWeb } from "./wants-web";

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

export const canReadFiles = deviceFiles !== null;

/**
 * What the model may call. The files are not here: the app runs those requests
 * by itself, and a model that sees the tools asks for access to tell a story.
 */
export function chatTools(
  messages: readonly ChatMessage[],
): ToolDefinitionForEngine[] {
  if (!wantsWeb(messages)) return [];
  return toolEngine
    .getEnabled()
    .filter(({ name }) => name === webSearchDefinition.name)
    .map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema,
    }));
}

export async function runChatTool(
  name: string,
  params: Record<string, unknown>,
): Promise<ToolResultForEngine> {
  const result = await toolEngine.execute(name, params, { requestConsent });
  return result.ok
    ? { success: true, data: result.data }
    : {
        success: false,
        error: result.error.message,
        errorCode: result.error.code,
      };
}
