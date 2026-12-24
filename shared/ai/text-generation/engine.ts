import { initLlama, type LlamaContext } from "llama.rn";
import { aiDebug, aiError, aiInfo, aiWarn } from "../log";
import { findModelById } from "./catalog";
import {
  buildContextConfig,
  InsufficientMemoryError,
  validateContextConfig,
} from "./config";
import { canRetry, degradeConfig, isOOMError } from "./oom-recovery";
import { runStream } from "./stream";
import { runToolPipeline } from "./tool-execution";
import type {
  CompletionOutput,
  ContextConfig,
  EngineState,
  GenerateOptions,
  LoadedModel,
  Message,
  ModelId,
  Result,
} from "./types";
import { fail, ok } from "./types";

interface InternalState {
  context: LlamaContext | null;
  modelId: ModelId | null;
  config: ContextConfig | null;
  path: string | null;
  stopFn: (() => Promise<void>) | null;
  isGenerating: boolean;
  isToolUseSupported: boolean;
  isThinkingSupported: boolean;
}

export class TextEngine {
  private state: InternalState = {
    context: null,
    modelId: null,
    config: null,
    path: null,
    stopFn: null,
    isGenerating: false,
    isToolUseSupported: false,
    isThinkingSupported: false,
  };

  /** Tail of the queue: loads, reloads and unloads run one at a time, in request order. */
  private loadQueue: Promise<unknown> = Promise.resolve();

  // ─── Lifecycle Methods ───

  getState(): EngineState {
    return {
      modelId: this.state.modelId,
      isLoaded: this.state.context !== null,
      isGenerating: this.state.isGenerating,
      isToolUseSupported: this.state.isToolUseSupported,
      isThinkingSupported: this.state.isThinkingSupported,
    };
  }

  isReady(): boolean {
    return this.state.context !== null;
  }

  getContext(): LlamaContext | null {
    return this.state.context;
  }

  getConfig(): ContextConfig | null {
    return this.state.config;
  }

  async loadModel(
    modelId: string,
    path: string,
    fileSizeBytes: number,
  ): Promise<Result<LoadedModel>> {
    const load = this.loadQueue.then(() =>
      this.doLoad(modelId, path, fileSizeBytes),
    );
    this.loadQueue = load.catch(() => {});
    return load;
  }

  async unloadModel(): Promise<Result<void>> {
    // Stop the answer right away, even if the unload has to wait for a load
    await this.cancel().catch(() => {});
    const unload = this.loadQueue.then(() => this.doUnload());
    this.loadQueue = unload.catch(() => {});
    return unload;
  }

  private async doUnload(): Promise<Result<void>> {
    const start = Date.now();
    aiInfo("UNLOAD:start", `modelId=${this.state.modelId}`);
    try {
      await this.cancel();
      await this.state.context?.parallel?.disable?.().catch(() => {});
      await this.state.context?.release?.().catch(() => {});
      this.resetState();
      const duration = Date.now() - start;
      aiInfo("UNLOAD:done", `duration_ms=${duration}`);
      return ok(undefined);
    } catch (error) {
      const duration = Date.now() - start;
      aiError("UNLOAD:error", `duration_ms=${duration}`, {
        error: (error as Error)?.message,
      });
      return fail("UNKNOWN", "Falha ao descarregar modelo.", error);
    }
  }

  async cancel(): Promise<void> {
    await this.state.stopFn?.();
    this.state.stopFn = null;
  }

  // ─── Internal helpers for submodules ───

  setGenerating(value: boolean): void {
    this.state.isGenerating = value;
  }

  setStopFn(fn: (() => Promise<void>) | null): void {
    this.state.stopFn = fn;
  }

  // ─── Private Methods ───

  private async doLoad(
    modelId: string,
    path: string,
    fileSizeBytes: number,
  ): Promise<Result<LoadedModel>> {
    if (this.state.modelId === modelId && this.state.config) {
      aiDebug("LOAD:skip", `model already loaded: ${modelId}`);
      return ok(this.describeLoadedModel(modelId, this.state.config));
    }

    const start = Date.now();
    aiInfo("LOAD:start", `modelId=${modelId}`, {
      modelId,
      path,
      fileSizeBytes,
    });

    try {
      await this.doUnload();

      const config = await buildContextConfig({ fileSizeBytes });
      if (!validateContextConfig(config)) {
        return fail("INVALID_CONFIG", "Configuração do modelo inválida.");
      }
      this.state.config = config;

      const context = await initLlama({ model: path, ...config });

      await this.enableParallel(context, config);
      this.state.context = context;
      this.state.modelId = modelId as ModelId;
      this.state.path = path;

      this.detectCapabilities(modelId);
      await this.warmup();

      const duration = Date.now() - start;
      aiInfo("LOAD:done", `modelId=${modelId} duration_ms=${duration}`, {
        modelId,
        duration,
        config,
      });

      return ok(this.describeLoadedModel(modelId, config));
    } catch (error) {
      if (error instanceof InsufficientMemoryError) {
        aiError("LOAD:insufficient-memory", error.message);
        return fail("INSUFFICIENT_MEMORY", error.message, error);
      }

      if (isOOMError(error) && canRetry(0)) {
        aiError("LOAD:oom", "retrying with degraded config");
        const degraded = degradeConfig(this.state.config!);
        this.state.config = degraded;
        return this.doLoadWithConfig(modelId, path, degraded, 1);
      }

      const duration = Date.now() - start;
      aiError("LOAD:error", `modelId=${modelId} duration_ms=${duration}`, {
        error: (error as Error)?.message,
      });
      return fail("LOAD_FAILED", "Falha ao carregar modelo.", error);
    }
  }

  private async doLoadWithConfig(
    modelId: string,
    path: string,
    config: ContextConfig,
    retryCount: number,
  ): Promise<Result<LoadedModel>> {
    const start = Date.now();
    try {
      await this.doUnload();

      const context = await initLlama({ model: path, ...config });

      await this.enableParallel(context, config);
      this.state.context = context;
      this.state.modelId = modelId as ModelId;
      this.state.path = path;
      this.state.config = config;

      this.detectCapabilities(modelId);
      await this.warmup();

      const duration = Date.now() - start;
      aiInfo("LOAD:done", `modelId=${modelId} (degraded) ms=${duration}`);

      return ok(this.describeLoadedModel(modelId, config));
    } catch (error) {
      if (isOOMError(error) && canRetry(retryCount)) {
        const degraded = degradeConfig(config);
        return this.doLoadWithConfig(modelId, path, degraded, retryCount + 1);
      }
      return fail("OOM", "Memória insuficiente para carregar o modelo.", error);
    }
  }

  /** The default batch is 512, and one above the size of the context closes the app. */
  private async enableParallel(
    context: LlamaContext,
    { n_batch }: ContextConfig,
  ): Promise<void> {
    try {
      await context.parallel.enable({ n_parallel: 1, n_batch });
    } catch (error) {
      // Not in the state yet, so nothing else would free it before a retry
      await context.release().catch(() => {});
      throw error;
    }
  }

  private describeLoadedModel(
    modelId: string,
    config: ContextConfig,
  ): LoadedModel {
    return {
      id: modelId as ModelId,
      config,
      isToolUseSupported: this.state.isToolUseSupported,
      isThinkingSupported: this.state.isThinkingSupported,
    };
  }

  private detectCapabilities(modelId: string): void {
    try {
      const jinja = this.state.context?.model?.chatTemplates?.jinja;
      this.state.isToolUseSupported = jinja?.defaultCaps?.tools === true;

      const catalogEntry = findModelById(modelId);
      const metadata = this.state.context?.model?.metadata as
        | Record<string, string>
        | undefined;
      const templateStr = metadata?.["tokenizer.chat_template"] ?? "";
      const hasThinkInTemplate = templateStr.toLowerCase().includes("think");
      this.state.isThinkingSupported =
        hasThinkInTemplate || catalogEntry?.supportsReasoning === true;

      aiInfo("LOAD:capabilities", `modelId=${modelId}`, {
        toolUse: this.state.isToolUseSupported,
        thinking: this.state.isThinkingSupported,
      });
    } catch {
      this.state.isToolUseSupported = false;
      this.state.isThinkingSupported = false;
      aiDebug("LOAD:capabilities:error", "could not detect capabilities");
    }
  }

  private async warmup(): Promise<void> {
    if (!this.state.context) return;
    aiDebug("LOAD:warmup:start", "warming up model");
    const start = Date.now();
    try {
      await this.state.context.completion(
        {
          messages: [{ role: "user", content: "." }],
          n_predict: 1,
          temperature: 0.0,
        },
        () => {},
      );
      await this.state.context?.clearCache?.();
      aiDebug("LOAD:warmup:done", `duration_ms=${Date.now() - start}`);
    } catch (error) {
      aiDebug("LOAD:warmup:skip", `error=${(error as Error)?.message}`);
    }
  }

  // ─── Generation Method ───

  async generate(
    messages: readonly Message[],
    options: GenerateOptions,
  ): Promise<Result<CompletionOutput>> {
    let hasOutput = false;
    const trackedOptions: GenerateOptions = {
      ...options,
      onEvent: (event) => {
        hasOutput = true;
        options.onEvent?.(event);
      },
    };

    const result = await this.runGeneration(messages, trackedOptions);
    if (result.ok || !isOOMError(result.error.cause)) return result;

    const recovered = await this.reloadWithDegradedConfig();
    // A retry after partial output would show the beginning of the answer twice
    if (recovered && !hasOutput && !options.abortSignal?.aborted) {
      return this.runGeneration(messages, options);
    }
    return fail(
      "OOM",
      "Memória insuficiente para gerar a resposta.",
      result.error.cause,
    );
  }

  /** Context size is fixed at load time, so degrading it needs a reload. */
  private async reloadWithDegradedConfig(): Promise<boolean> {
    const { modelId, path, config } = this.state;
    if (!modelId || !path || !config) return false;

    aiWarn("ENGINE:oom-degraded", "OOM during generation, reloading model");
    const reload = this.loadQueue.then(async () => {
      // Another model may have been loaded while this one waited in the queue
      if (this.state.modelId !== modelId) return false;
      const degraded = degradeConfig(config);
      return (await this.doLoadWithConfig(modelId, path, degraded, 1)).ok;
    });
    this.loadQueue = reload.catch(() => {});
    return reload;
  }

  private async runGeneration(
    messages: readonly Message[],
    options: GenerateOptions,
  ): Promise<Result<CompletionOutput>> {
    if (!this.isReady()) {
      return fail(
        "MODEL_NOT_LOADED",
        "No model loaded. Call loadModel() first.",
      );
    }

    this.state.isGenerating = true;

    try {
      const context = this.state.context!;
      const config = this.state.config!;

      const toolDefs =
        options.tools && this.state.isToolUseSupported
          ? options.tools.map((t) => ({
              type: "function" as const,
              function: {
                name: t.name,
                description: t.description,
                parameters: t.inputSchema,
              },
            }))
          : undefined;

      // If tool calls are enabled, use the pipeline
      if (options.onToolCall && toolDefs) {
        const completionFn = (msgs: readonly Message[]) =>
          runStream(context, msgs, options, config, toolDefs, (stop) => {
            this.state.stopFn = async () => {
              stop();
            };
          });
        return await runToolPipeline(messages, options, completionFn);
      }

      // Simple generation without tools
      return await runStream(
        context,
        messages,
        options,
        config,
        toolDefs,
        (stop) => {
          this.state.stopFn = async () => {
            stop();
          };
        },
      );
    } catch (error) {
      return fail(
        "GENERATION_FAILED",
        "Unexpected error during generation",
        error,
      );
    } finally {
      this.state.isGenerating = false;
      this.state.stopFn = null;
    }
  }

  private resetState(): void {
    this.state.context = null;
    this.state.modelId = null;
    this.state.path = null;
    this.state.config = null;
    this.state.stopFn = null;
    this.state.isGenerating = false;
    this.state.isToolUseSupported = false;
    this.state.isThinkingSupported = false;
  }
}
