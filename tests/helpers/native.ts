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

/** O que o modelo simulado faz a cada geração (o aquecimento não conta). */
export type Generation = (emit: (data: TokenData) => void) => Promise<void>;

const files = new Set<string>();
const downloads: FakeDownload[] = [];

const device = {
  os: "android" as "android" | "ios",
  totalMemory: 8 * GB,
  usedMemory: 2 * GB,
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
    return { downloadAsync: () => done };
  },
};

const llama = {
  /** Parâmetros de cada initLlama. */
  inits: [] as Record<string, unknown>[],
  /** Parâmetros de cada geração, sem o aquecimento. */
  completions: [] as Record<string, unknown>[],
  stops: 0,
  releases: 0,
  initError: null as Error | null,
  generation: (async () => {}) as Generation,

  initLlama: async (params: Record<string, unknown>) => {
    llama.inits.push(params);
    if (llama.initError) throw llama.initError;
    return {
      release: async () => void llama.releases++,
      parallel: {
        enable: async () => true,
        disable: async () => {},
        completion: async (
          completionParams: Record<string, unknown>,
          onToken: (requestId: number, data: TokenData) => void,
        ) => {
          const isWarmup = completionParams.n_predict === 1;
          if (!isWarmup) llama.completions.push(completionParams);
          const promise = isWarmup
            ? Promise.resolve()
            : llama.generation((data) => onToken(1, data));
          return {
            promise: promise.then(() => ({ timings: { predicted_n: 1 } })),
            stop: async () => void llama.stops++,
          };
        },
      },
    };
  },
};

export const native = {
  device,
  files,
  downloads,
  fileSystem,
  llama,
  reset() {
    Object.assign(device, {
      os: "android",
      totalMemory: 8 * GB,
      usedMemory: 2 * GB,
    });
    files.clear();
    downloads.length = 0;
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
