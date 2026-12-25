import type { ToolResultForEngine } from "@/shared/ai/text-generation";
import {
  createFileTools,
  getToolEngine,
  readPageDefinition,
  webSearchDefinition,
} from "@/shared/ai/tools";
import { deviceFiles } from "@/shared/device-files";
import { getNetworkStateAsync } from "expo-network";

async function isOnline(): Promise<boolean> {
  try {
    return (await getNetworkStateAsync()).isConnected !== false;
  } catch {
    return true;
  }
}

const toolEngine = getToolEngine();
toolEngine.register({ ...webSearchDefinition, isAvailable: isOnline });
toolEngine.register(readPageDefinition);
if (deviceFiles) {
  for (const tool of createFileTools(deviceFiles)) toolEngine.register(tool);
}

export const canReadFiles = deviceFiles !== null;

/**
 * The model does not see these tools: the app recognizes the request and runs
 * them. The small models ignored the search, or used it to tell a story.
 */
export async function runChatTool(
  name: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<ToolResultForEngine> {
  const result = await toolEngine.execute(name, params, { signal });
  return result.success
    ? { success: true, data: result.data }
    : {
        success: false,
        error: result.error.message,
        errorCode: result.error.code,
      };
}
