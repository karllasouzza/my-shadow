import { ToolEngine } from "./engine";

export { createFileTools } from "./handlers/device-files";
export { readPageDefinition } from "./handlers/read-page";
export { webSearchDefinition } from "./handlers/web-search";
export type { ToolDefinition, WebPage } from "./types";

let instance: ToolEngine | null = null;

export function getToolEngine(): ToolEngine {
  return (instance ??= new ToolEngine());
}
