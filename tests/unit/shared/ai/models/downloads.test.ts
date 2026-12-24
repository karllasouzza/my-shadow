import { beforeEach, describe, expect, it, mock } from "bun:test";

const FOLDER = "file:///documents/models/";
const disk = new Map<string, string>();
let answer: () => { status: number } = () => ({ status: 200 });

mock.module("expo-file-system/legacy", () => ({
  documentDirectory: "file:///documents/",
  getInfoAsync: async (uri: string) => ({
    exists: uri.endsWith("/") || disk.has(uri),
  }),
  makeDirectoryAsync: async () => {},
  readDirectoryAsync: async () =>
    [...disk.keys()].map((uri) => uri.split("/").at(-1)!),
  deleteAsync: async (uri: string) => void disk.delete(uri),
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    disk.set(to, disk.get(from)!);
    disk.delete(from);
  },
  createDownloadResumable: (_url: string, target: string) => ({
    async downloadAsync() {
      disk.set(target, "content");
      return { uri: target, ...answer() };
    },
  }),
}));
mock.module("@/shared/ai/text-generation", () => ({ getTextEngine() {} }));
mock.module("@/shared/ai/log", () => ({
  aiDebug() {},
  aiInfo() {},
  aiError() {},
}));

const {
  downloadModelById,
  getDownloadedModels,
  invalidateDownloadedModelsCache,
} = await import("@/shared/ai/models/downloads");

const download = () => downloadModelById("qwen", "https://a/b.gguf", "gguf");
async function listed() {
  invalidateDownloadedModelsCache();
  const result = await getDownloadedModels();
  return result.success ? Object.keys(result.data) : null;
}

beforeEach(() => {
  disk.clear();
  answer = () => ({ status: 200 });
});

describe("downloads", () => {
  it("só dá o nome final ao modelo que chegou inteiro", async () => {
    let during: string[] = [];
    answer = () => {
      during = [...disk.keys()];
      return { status: 200 };
    };
    expect((await download()).success).toBe(true);
    // What would stay on the phone if the app closed at this point
    expect(during.some((uri) => uri.endsWith(".gguf"))).toBe(false);
    expect([...disk.keys()].map((uri) => uri.split("/").at(-1))).toEqual([
      "qwen.gguf",
    ]);
    expect(await listed()).toEqual(["qwen"]);
  });

  it("um download interrompido não aparece como baixado, e pode recomeçar", async () => {
    disk.set(`${FOLDER}qwen.gguf.partial`, "half");
    expect(await listed()).toEqual([]);
    expect((await download()).success).toBe(true);
    expect(await listed()).toEqual(["qwen"]);
  });

  it("não guarda a página de erro do servidor como modelo", async () => {
    answer = () => ({ status: 404 });
    expect((await download()).success).toBe(false);
    expect(disk.size).toBe(0);
  });

  it("um modelo já baixado continua na lista e não baixa de novo", async () => {
    disk.set(`${FOLDER}qwen.gguf`, "whole");
    expect(await listed()).toEqual(["qwen"]);
    expect((await download()).success).toBe(true);
    expect(disk.get(`${FOLDER}qwen.gguf`)).toBe("whole");
  });
});
