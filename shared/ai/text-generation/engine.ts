import { readDevice } from "@/shared/device";
import { fail, ok, type Result } from "@/shared/utils/app-error";
import { initLlama, loadLlamaModelInfo, type LlamaContext } from "llama.rn";
import * as contextCache from "../context-cache";
import { aiDebug, aiError, aiInfo, aiWarn } from "../log";
import {
  buildContextConfig,
  InsufficientMemoryError,
  validateContextConfig,
  type ModelMetadata,
} from "./config";
import { STOP_RETRY_MS } from "./constants";
import { fitMessages } from "./context-window";
import { canRetry, degradeConfig, isOOMError } from "./oom-recovery";
import { countPromptTokens, createStreamConfig, runStream } from "./stream";
import { runToolPipeline } from "./tool-execution";
import type {
  CompletionOutput,
  ContextConfig,
  EngineState,
  GenerateOptions,
  LoadedModel,
  Message,
  ModelId,
  ToolDefinitionForEngine,
} from "./types";

interface InternalState {
  context: LlamaContext | null;
  modelId: ModelId | null;
  config: ContextConfig | null;
  path: string | null;
  fileSizeBytes: number;
  isToolUseSupported: boolean;
  isThinkingSupported: boolean;
}

/** A smaller gain than this does not pay for writing the file again. */
const MIN_NEW_TOKENS_TO_SAVE = 256;

/** A quick follow-up should not find the engine busy preparing. */
const IDLE_BEFORE_PREPARING_MS = 1000;

/** Templates format an answer differently while it is the last message. */
const NEXT_USER_MESSAGE: Message = { role: "user", content: "" };

/**
 * A spoken conversation has other instructions, so it is another cache of the
 * same conversation. With one cache for both, talking would erase the chat's.
 */
export const voiceCacheId = (conversationId: string) =>
  `voice:${conversationId}`;

/** The conversation whose tokens are in the context. */
interface ActiveCache {
  conversationId?: string;
  /** Where the conversation is cut to fit the context. */
  cut: number;
  tokens: number;
  saved: { cut: number; tokens: number };
}

const emptyCache = (conversationId?: string): ActiveCache => ({
  conversationId,
  cut: 0,
  tokens: 0,
  saved: { cut: 0, tokens: 0 },
});

export class TextEngine {
  private state: InternalState = {
    context: null,
    modelId: null,
    config: null,
    path: null,
    fileSizeBytes: 0,
    isToolUseSupported: false,
    isThinkingSupported: false,
  };

  /** Tail of the queue: loads, reloads and unloads run one at a time, in request order. */
  private loadQueue: Promise<unknown> = Promise.resolve();

  /** The request being answered, tool calls included; one at a time. */
  private generation: Promise<unknown> | null = null;
  /** Stops the current request, whoever asks for it. */
  private stopper = new AbortController();
  /** Deleted while being answered, so the answer must not save them again. */
  private forgotten = new Set<string>();
  /** Tail of the native calls: the context accepts one at a time. */
  private nativeCalls: Promise<unknown> = Promise.resolve();
  private isCompleting = false;
  private isPreparing = false;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private cache = emptyCache();

  // ─── Lifecycle Methods ───

  getState(): EngineState {
    return {
      modelId: this.state.modelId,
      isLoaded: this.state.context !== null,
      isGenerating: this.generation !== null,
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

  async loadModel(
    modelId: string,
    path: string,
    fileSizeBytes: number,
    supportsReasoning = false,
  ): Promise<Result<LoadedModel>> {
    const load = this.loadQueue.then(() =>
      this.doLoad(modelId, path, fileSizeBytes, supportsReasoning),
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
      void this.stopPreparing();
      if (this.isCompleting) await this.cancel();
      await this.exclusive(async () => {
        await this.saveCache();
        await this.state.context?.release().catch(() => {});
        this.resetState();
      });
      const duration = Date.now() - start;
      aiInfo("UNLOAD:done", `duration_ms=${duration}`);
      return ok(undefined);
    } catch (error) {
      const duration = Date.now() - start;
      aiError("UNLOAD:error", `duration_ms=${duration}`, {
        error: (error as Error)?.message,
      });
      return fail("UNKNOWN_ERROR", "Falha ao descarregar modelo.", error);
    }
  }

  async cancel(): Promise<void> {
    this.stopper.abort();
  }

  /** Keeps the current conversation in a file, for when the app is closed. */
  async persistCache(): Promise<void> {
    if (this.generation) return;
    await this.exclusive(() => this.saveCache());
  }

  /** Reads the definitions right after loading, before the first message. */
  async prepareTools(tools: readonly ToolDefinitionForEngine[]): Promise<void> {
    const toolDefs = this.toToolDefs(tools);
    if (!toolDefs) return;
    await this.exclusive(async () => {
      const hasConversation = this.cache.conversationId !== undefined;
      if (hasConversation || this.cache.tokens > 0) return;
      await this.prepare([NEXT_USER_MESSAGE], {}, toolDefs);
    });
  }

  /**
   * Reads a conversation before its next message, as when a screen opens. When
   * it ends with the person, that message may still be growing.
   */
  async prepareConversation(
    history: readonly Message[],
    options: Pick<GenerateOptions, "conversationId" | "enableThinking">,
  ): Promise<void> {
    const isGrowing = history.at(-1)?.role === "user";
    await this.exclusive(async () => {
      const { context, config } = this.state;
      if (!context || !config || this.generation) return;
      // It would take out of the cache what is read here
      clearTimeout(this.idleTimer);
      const { conversationId } = options;
      await this.switchConversation(context, conversationId, config.n_ctx!);
      await this.prepare(
        isGrowing ? history : [...history, NEXT_USER_MESSAGE],
        options,
      );
    });
  }

  /** Call it when a conversation is deleted. Forgets the spoken one too. */
  async forgetConversation(conversationId: string): Promise<void> {
    const ids = [conversationId, voiceCacheId(conversationId)];
    for (const id of ids) this.forgotten.add(id);
    await this.exclusive(async () => {
      const { conversationId: active } = this.cache;
      if (this.state.context && active && ids.includes(active)) {
        await this.discardCache(this.state.context);
      }
      for (const id of ids) await contextCache.removeConversation(id);
    });
  }

  /** Call it when a model is deleted, after unloading it. */
  async forgetModel(modelId: string): Promise<void> {
    await this.exclusive(async () => contextCache.removeModel(modelId));
  }

  // ─── Private Methods ───

  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    const call = this.nativeCalls.then(run);
    this.nativeCalls = call.catch(() => {});
    return call;
  }

  private cacheModel(): contextCache.CacheModel {
    const { modelId, fileSizeBytes, config } = this.state;
    return {
      modelId: modelId!,
      modelBytes: fileSizeBytes,
      cacheTypeK: String(config!.cache_type_k),
      cacheTypeV: String(config!.cache_type_v),
    };
  }

  private async saveCache(): Promise<void> {
    const { conversationId, cut, tokens, saved } = this.cache;
    const { context } = this.state;
    if (!context || conversationId === undefined || tokens === 0) return;
    if (this.forgotten.has(conversationId)) return;
    const isUpToDate =
      cut === saved.cut && tokens - saved.tokens < MIN_NEW_TOKENS_TO_SAVE;
    if (isUpToDate) return;

    const model = this.cacheModel();
    if (await contextCache.save(context, conversationId, model, cut)) {
      this.cache.saved = { cut, tokens };
    }
  }

  private async switchConversation(
    context: LlamaContext,
    conversationId: string | undefined,
    nCtx: number,
  ): Promise<void> {
    if (this.cache.conversationId === conversationId) return;
    await this.saveCache();
    this.cache = emptyCache(conversationId);
    if (conversationId === undefined) return;

    const saved = await contextCache.restore(
      context,
      conversationId,
      this.cacheModel(),
      nCtx,
    );
    if (!saved) return;
    const state = { cut: saved.cut, tokens: saved.tokenCount };
    this.cache = { conversationId, ...state, saved: state };
  }

  private async doLoad(
    modelId: string,
    path: string,
    fileSizeBytes: number,
    supportsReasoning: boolean,
  ): Promise<Result<LoadedModel>> {
    if (this.state.modelId === modelId && this.state.config) {
      aiDebug("LOAD:skip", `model already loaded: ${modelId}`);
      return ok(this.describeLoadedModel(modelId, this.state.config));
    }

    aiInfo("LOAD:start", `modelId=${modelId}`, {
      modelId,
      path,
      fileSizeBytes,
    });

    try {
      // Free the previous model first: it counts against the memory read below
      await this.doUnload();

      const [device, metadata] = await Promise.all([
        readDevice(),
        loadLlamaModelInfo(path) as Promise<ModelMetadata>,
      ]);
      const config = buildContextConfig(device, fileSizeBytes, metadata);
      if (!validateContextConfig(config)) {
        return fail("INVALID_CONFIG", "Configuração do modelo inválida.");
      }
      return await this.openContext(
        modelId,
        path,
        fileSizeBytes,
        supportsReasoning,
        config,
        0,
      );
    } catch (error) {
      if (error instanceof InsufficientMemoryError) {
        aiError("LOAD:insufficient-memory", error.message);
        return fail("INSUFFICIENT_MEMORY", error.message, error);
      }
      aiError("LOAD:error", `modelId=${modelId}`, {
        error: (error as Error)?.message,
      });
      return fail("LOAD_FAILED", "Falha ao carregar modelo.", error);
    }
  }

  private async openContext(
    modelId: string,
    path: string,
    fileSizeBytes: number,
    supportsReasoning: boolean,
    config: ContextConfig,
    retryCount: number,
  ): Promise<Result<LoadedModel>> {
    const start = Date.now();
    try {
      await this.doUnload();

      const context = await initLlama({ model: path, ...config });
      this.detectCapabilities(modelId, context, supportsReasoning);
      await this.warmup(context);

      // Set last, so that no request reaches a context that is warming up
      this.state.context = context;
      this.state.modelId = modelId as ModelId;
      this.state.path = path;
      this.state.fileSizeBytes = fileSizeBytes;
      this.state.config = config;

      const duration = Date.now() - start;
      aiInfo("LOAD:done", `modelId=${modelId} duration_ms=${duration}`, {
        modelId,
        duration,
        config,
      });
      return ok(this.describeLoadedModel(modelId, config));
    } catch (error) {
      const isOOM = isOOMError(error);
      aiError("LOAD:error", `modelId=${modelId} oom=${isOOM}`, {
        error: (error as Error)?.message,
      });
      if (isOOM && canRetry(retryCount)) {
        const degraded = degradeConfig(config);
        return this.openContext(
          modelId,
          path,
          fileSizeBytes,
          supportsReasoning,
          degraded,
          retryCount + 1,
        );
      }
      return isOOM
        ? fail(
            "OUT_OF_MEMORY",
            "Memória insuficiente para carregar o modelo.",
            error,
          )
        : fail("LOAD_FAILED", "Falha ao carregar modelo.", error);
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

  private detectCapabilities(
    modelId: string,
    context: LlamaContext,
    supportsReasoning: boolean,
  ): void {
    try {
      const jinja = context.model?.chatTemplates?.jinja;
      this.state.isToolUseSupported = jinja?.defaultCaps?.tools === true;

      const metadata = context.model?.metadata as
        Record<string, string> | undefined;
      const templateStr = metadata?.["tokenizer.chat_template"] ?? "";
      const hasThinkInTemplate = templateStr.toLowerCase().includes("think");
      this.state.isThinkingSupported = hasThinkInTemplate || supportsReasoning;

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

  private async warmup(context: LlamaContext): Promise<void> {
    aiDebug("LOAD:warmup:start", "warming up model");
    const start = Date.now();
    try {
      await context.completion(
        {
          messages: [{ role: "user", content: "." }],
          n_predict: 1,
          temperature: 0.0,
        },
        () => {},
      );
      await context.clearCache();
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
    while (this.generation) {
      // A cancelled request may still be finishing its last step
      if (!this.stopper.signal.aborted) {
        return fail("BUSY", "Já há uma resposta em andamento.");
      }
      await this.generation;
    }

    const stopper = new AbortController();
    this.stopper = stopper;
    const stop = () => stopper.abort();
    options.abortSignal?.addEventListener("abort", stop, { once: true });
    if (options.abortSignal?.aborted) stop();
    if (options.conversationId) this.forgotten.delete(options.conversationId);
    const generation = this.generateWithRecovery(messages, {
      ...options,
      abortSignal: stopper.signal,
    });
    this.generation = generation;
    void this.stopPreparing();
    try {
      const result = await generation;
      if (result.success)
        this.prepareWhenIdle(
          options.history ?? messages,
          result.data.text,
          options,
        );
      return result;
    } finally {
      options.abortSignal?.removeEventListener("abort", stop);
      this.generation = null;
    }
  }

  private async generateWithRecovery(
    messages: readonly Message[],
    options: GenerateOptions,
  ): Promise<Result<CompletionOutput>> {
    let hasOutput = false;
    const trackedOptions: GenerateOptions = {
      ...options,
      onEvent: (event) => {
        hasOutput ||= event.type === "text" || event.type === "thinking";
        options.onEvent?.(event);
      },
      // Running a tool twice could ask the user for permission twice
      onToolCall:
        options.onToolCall &&
        ((name, params) => {
          hasOutput = true;
          return options.onToolCall!(name, params);
        }),
    };

    const result = await this.runGeneration(messages, trackedOptions);
    if (
      !result.success &&
      result.error.code === "MESSAGE_TOO_LONG" &&
      options.history
    ) {
      const { history, ...rest } = options;
      return this.generateWithRecovery(history, rest);
    }
    if (result.success || !isOOMError(result.error.cause)) return result;

    const recovered = await this.reloadWithDegradedConfig();
    // A retry after partial output would show the beginning of the answer twice
    if (recovered && !hasOutput && !options.abortSignal?.aborted) {
      return this.runGeneration(messages, options);
    }
    return fail(
      "OUT_OF_MEMORY",
      "Memória insuficiente para gerar a resposta.",
      result.error.cause,
    );
  }

  /** Context size is fixed at load time, so degrading it needs a reload. */
  private async reloadWithDegradedConfig(): Promise<boolean> {
    const { modelId, path, fileSizeBytes, config, isThinkingSupported } =
      this.state;
    if (!modelId || !path || !config) return false;

    aiWarn("ENGINE:oom-degraded", "OOM during generation, reloading model");
    const reload = this.loadQueue.then(async () => {
      // Another model may have been loaded while this one waited in the queue
      if (this.state.modelId !== modelId) return false;
      const degraded = degradeConfig(config);
      return (
        await this.openContext(
          modelId,
          path,
          fileSizeBytes,
          isThinkingSupported,
          degraded,
          1,
        )
      ).success;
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

    try {
      const context = this.state.context!;
      const config = this.state.config!;

      const toolDefs = this.toToolDefs(options.tools);

      // If tool calls are enabled, use the pipeline
      if (options.onToolCall && toolDefs) {
        const completionFn = (msgs: readonly Message[]) =>
          this.complete(context, msgs, options, config, toolDefs);
        return await runToolPipeline(messages, options, completionFn);
      }

      // Simple generation without tools
      return await this.complete(context, messages, options, config, toolDefs);
    } catch (error) {
      return fail(
        "GENERATION_FAILED",
        "Unexpected error during generation",
        error,
      );
    }
  }

  private complete(
    ...args: Parameters<TextEngine["fitAndRun"]>
  ): Promise<Result<CompletionOutput>> {
    return this.exclusive(async () => {
      // The model may be unloaded while a tool waits for the user's consent
      if (args[0] !== this.state.context) {
        return fail("ABORTED", "The model was unloaded");
      }
      this.isCompleting = true;
      try {
        const result = await this.fitAndRun(...args);
        if (!result.success && result.error.code === "GENERATION_FAILED") {
          await this.discardCache(args[0]);
        }
        return result;
      } finally {
        this.isCompleting = false;
      }
    });
  }

  private toToolDefs(tools?: readonly ToolDefinitionForEngine[]) {
    if (!tools || !this.state.isToolUseSupported) return undefined;
    return tools.map((tool) => ({
      type: "function" as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
      },
    }));
  }

  private prepareWhenIdle(
    messages: readonly Message[],
    answer: string,
    options: GenerateOptions,
  ): void {
    const history: Message[] = [
      ...messages,
      { role: "assistant", content: answer },
      NEXT_USER_MESSAGE,
    ];
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      void this.exclusive(async () => {
        if (this.cache.conversationId !== options.conversationId) return;
        await this.prepare(history, options, this.toToolDefs(options.tools));
      });
    }, IDLE_BEFORE_PREPARING_MS);
  }

  /** Leaves the messages in the cache without generating anything. */
  private async prepare(
    messages: readonly Message[],
    options: GenerateOptions,
    toolDefs?: unknown[],
  ): Promise<void> {
    const { context, config } = this.state;
    if (!context || !config || this.generation) return;
    this.isPreparing = true;
    const start = Date.now();
    try {
      const fit = await fitMessages(
        messages,
        (candidate) => countPromptTokens(context, candidate, options, toolDefs),
        config.n_ctx!,
        this.cache.cut,
      );
      if (!fit || this.generation) return;
      this.cache.cut = fit.cut;
      const result = await context.completion({
        ...createStreamConfig(fit.messages, options, config, toolDefs),
        // The token is discarded. With 0 the engine would add the time spent
        // here to the measurements of the next request
        n_predict: 1,
        add_generation_prompt: false,
      });
      this.cache.tokens = result.tokens_cached;
      aiInfo("CACHE:prepared", `tokens=${result.tokens_cached}`, {
        ms: Date.now() - start,
        interrupted: result.interrupted,
      });
    } catch (error) {
      aiWarn("CACHE:prepare-failed", (error as Error)?.message);
      await this.discardCache(context);
    } finally {
      this.isPreparing = false;
    }
  }

  private async stopPreparing(): Promise<void> {
    clearTimeout(this.idleTimer);
    // A stop that comes just before the native call starts is lost
    while (this.isPreparing) {
      await this.state.context?.stopCompletion();
      await new Promise((resolve) => setTimeout(resolve, STOP_RETRY_MS));
    }
  }

  /** After a failure the tokens in the context can't be trusted. */
  private async discardCache(context: LlamaContext): Promise<void> {
    this.cache = emptyCache();
    await context.clearCache().catch(() => {});
  }

  private async fitAndRun(
    context: LlamaContext,
    messages: readonly Message[],
    options: GenerateOptions,
    config: ContextConfig,
    toolDefs?: unknown[],
  ): Promise<Result<CompletionOutput>> {
    await this.switchConversation(
      context,
      options.conversationId,
      config.n_ctx!,
    );
    const fit = await fitMessages(
      messages,
      (candidate) => countPromptTokens(context, candidate, options, toolDefs),
      config.n_ctx!,
      this.cache.cut,
      options.isLongReply ? config.n_ctx! / 2 : undefined,
    );
    if (!fit) {
      return messages.at(-1)?.role === "user"
        ? fail("MESSAGE_TOO_LONG", "A mensagem não cabe no contexto do modelo.")
        : fail("GENERATION_FAILED", "O resultado da ferramenta não cabe.");
    }
    this.cache.cut = fit.cut;
    options.onEvent?.({ type: "context", cutMessages: fit.cut });

    // Stopping has no effect on the engine before the native call starts
    if (options.abortSignal?.aborted)
      return fail("ABORTED", "Generation aborted");
    return runStream(
      context,
      fit.messages,
      options,
      config,
      toolDefs,
      (tokens) => (this.cache.tokens = tokens),
    );
  }

  private resetState(): void {
    this.state.context = null;
    this.state.modelId = null;
    this.state.path = null;
    this.state.config = null;
    this.cache = emptyCache();
    this.state.isToolUseSupported = false;
    this.state.isThinkingSupported = false;
  }
}
