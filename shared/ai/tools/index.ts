import { ToolEngine } from "./engine";

export {
  answerConsent,
  denyPendingConsents,
  pendingConsents$,
  requestConsent,
} from "./consent";
export { createFileTools, FILE_TOOLS } from "./handlers/device-files";
export { DOCUMENT_TOOLS, documentTools } from "./handlers/documents";
export { webSearchDefinition } from "./handlers/web-search";
export type { ToolDefinition } from "./types";

let instance: ToolEngine | null = null;

export function getToolEngine(): ToolEngine {
  return (instance ??= new ToolEngine());
}
