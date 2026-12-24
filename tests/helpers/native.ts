/** Estado controlável dos módulos nativos simulados em tests/setup.ts. */

export const GB = 1024 ** 3;
export const MODELS_DIR = "file:///documents/models/";

type ProgressCallback = (p: {
  totalBytesWritten: number;
  totalBytesExpectedToWrite: number;
}) => void;

export interface FakeDownload {
  url: string;
  destUri: string;
  progress: (written: number, total: number) => void;
  finish: () => void;
  fail: (error: Error) => void;
}

interface TokenData {
  token?: string;
  reasoning_content?: string;
}

/** O que o modelo simulado faz a cada geração. */
export type Generation = (emit: (data: TokenData) => void) => Promise<void>;

const files = new Set<string>();
const downloads: FakeDownload[] = [];

const device = {
  os: "android" as "android" | "ios",
  totalMemory: 8 * GB,
  usedMemory: 2 * GB,
  brand: "motorola",
  model: "moto g",
};

const fileSystem = {
  documentDirectory: "file:///documents/",
  getInfoAsync: async (uri: string) => ({
    exists: uri.endsWith("/")
      ? [...files].some((f) => f.startsWith(uri))
      : files.has(uri),
  }),
  makeDirectoryAsync: async (uri: string) => void files.add(uri),
  readDirectoryAsync: async (uri: string) =>
    [...files]
      .filter((f) => f.startsWith(uri) && f !== uri)
      .map((f) => f.slice(uri.length)),
  deleteAsync: async (uri: string) => void files.delete(uri),
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    files.delete(from);
    files.add(to);
  },
  createDownloadResumable: (
    url: string,
    destUri: string,
    _options: unknown,
    onProgress: ProgressCallback,
  ) => {
    let finish!: () => void;
    let fail!: (error: Error) => void;
    const done = new Promise<{ uri: string; status: number }>(
      (resolve, reject) => {
        finish = () => {
          files.add(destUri);
          resolve({ uri: destUri, status: 200 });
        };
        fail = reject;
      },
    );
    downloads.push({
      url,
      destUri,
      progress: (totalBytesWritten, totalBytesExpectedToWrite) =>
        onProgress({ totalBytesWritten, totalBytesExpectedToWrite }),
      finish,
      fail,
    });
    return { downloadAsync: () => done, pauseAsync: async () => {} };
  },
};

const llama = {
  /** Parâmetros de cada initLlama. */
  inits: [] as Record<string, unknown>[],
  /** Parâmetros de cada geração. */
  completions: [] as Record<string, unknown>[],
  stops: 0,
  releases: 0,
  initError: null as Error | null,
  generation: (async () => {}) as Generation,

  initLlama: async (params: Record<string, unknown>) => {
    llama.inits.push(params);
    if (llama.initError) throw llama.initError;
    return {
      model: {},
      release: async () => void llama.releases++,
      clearCache: async () => {},
      stopCompletion: async () => void llama.stops++,
      getFormattedChat: async (messages: { content: string }[]) => ({
        prompt: messages.map(({ content }) => content).join(""),
      }),
      tokenize: async (text: string) => ({ tokens: [...text] }),
      completion: async (
        completionParams: Record<string, unknown>,
        onToken: (data: TokenData) => void,
      ) => {
        const isWarmup = completionParams.n_predict === 1;
        if (isWarmup) return {};
        llama.completions.push(completionParams);
        await llama.generation(onToken);
        return { timings: { predicted_n: 1 } };
      },
    };
  },
};

const whisper = {
  /** Caminho de cada modelo de voz carregado. */
  inits: [] as string[],
  initWhisper: async ({ filePath }: { filePath: string }) => {
    whisper.inits.push(filePath);
    return { release: async () => {} };
  },
};

export const native = {
  device,
  files,
  downloads,
  fileSystem,
  llama,
  whisper,
  reset() {
    Object.assign(device, {
      os: "android",
      totalMemory: 8 * GB,
      usedMemory: 2 * GB,
      brand: "motorola",
      model: "moto g",
    });
    files.clear();
    downloads.length = 0;
    whisper.inits = [];
    Object.assign(llama, {
      inits: [],
      completions: [],
      stops: 0,
      releases: 0,
      initError: null,
      generation: async () => {},
    });
  },
};

/** Espera as promessas já resolvidas (e as encadeadas a elas) terminarem. */
export const settle = () => new Promise<void>((r) => setTimeout(r, 0));
