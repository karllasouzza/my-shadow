import { ToolEngine } from "./engine";

export {
  answerConsent,
  denyPendingConsents,
  pendingConsents$,
  requestConsent,
} from "./consent";
export { webSearchDefinition } from "./handlers/web-search";
export type { ToolDefinition } from "./types";

let instance: ToolEngine | null = null;

export function getToolEngine(): ToolEngine {
  return (instance ??= new ToolEngine());
}
