import { ToolEngine } from "./engine";

export { createFileTools } from "./handlers/device-files";
export { webSearchDefinition } from "./handlers/web-search";
export type { ToolDefinition } from "./types";

let instance: ToolEngine | null = null;

export function getToolEngine(): ToolEngine {
  return (instance ??= new ToolEngine());
}
