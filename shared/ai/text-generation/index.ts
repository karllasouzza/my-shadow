// Singleton export
export { TextEngine } from "./engine";
export { getTextEngine } from "./singleton";

// Types
export type {
    CompletionOutput,
    CompletionTimings, ContextConfig, EngineState,
    GenerateOptions, JSONSchemaObject, LoadedModel, Message,
    MessageRole, ModelId, StreamAccumulator, StreamEvent, ToolCall, ToolDefinitionForEngine,
    ToolResultForEngine
} from "./types";

// Catalog
export { findModelById, getAllModels, getModelsByRam } from "./catalog";
