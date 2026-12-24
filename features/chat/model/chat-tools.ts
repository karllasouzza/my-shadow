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

export const chatTools = (): ToolDefinitionForEngine[] =>
  toolEngine.getEnabled().map(({ name, description, inputSchema }) => ({
    name,
    description,
    inputSchema,
  }));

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
