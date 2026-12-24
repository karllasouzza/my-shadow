import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { LlamaContext } from "llama.rn";
import fs from "node:fs";
import path from "node:path";
import * as fileSystem from "../../../../helpers/file-system";

const { cacheRoot, disk, File } = fileSystem;
const MB = 1024 ** 2;
const buildInfo = { number: "1", commit: "a" };
let encryptFails = false;

mock.module("expo-file-system", () => fileSystem);
mock.module("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: async (_: string, text: string) =>
    new Bun.CryptoHasher("sha256").update(text).digest("hex"),
}));
mock.module("llama.rn", () => ({ BuildInfo: buildInfo }));
mock.module("@/shared/ai/log", () => ({ aiInfo() {}, aiWarn() {} }));
mock.module("@/modules/ai-native", () => ({
  fileVault: {
    async encryptFile(source: string, target: string, header: string) {
      if (encryptFails) throw new Error("disk full");
      const content = fs.readFileSync(source, "utf8");
      fs.writeFileSync(target, JSON.stringify({ header, content }));
    },
    async decryptFile(source: string, target: string) {
      const { header, content } = JSON.parse(fs.readFileSync(source, "utf8"));
      if (content === "corrupted") {
        fs.writeFileSync(target, "partial");
        throw new Error("bad tag");
      }
      fs.writeFileSync(target, content);
      // As FileVault.kt does
      fs.utimesSync(source, new Date(), new Date());
      return header;
    },
    readFileHeader: async (source: string) =>
      JSON.parse(fs.readFileSync(source, "utf8")).header,
  },
}));

const store = await import("@/shared/ai/context-cache/store");

const model = {
  modelId: "qwen3-0.6b",
  modelBytes: 484,
  cacheTypeK: "q8_0",
  cacheTypeV: "q8_0",
};
const state = { tokenCount: 1000, cut: 2 };

/** A context whose cache is just a text. */
function fakeContext(cache = "tokens") {
  return {
    cache,
    loadedTokens: 1000,
    async saveSession(file: string) {
      fs.writeFileSync(file, this.cache);
      return 1000;
    },
    async clearCache() {
      this.cache = "";
    },
    async loadSession(file: string) {
      this.cache = fs.readFileSync(file, "utf8");
      return { tokens_loaded: this.loadedTokens, prompt: "" };
    },
  };
}
const as = (context: unknown) => context as LlamaContext;
const save = (id: string, using = model) =>
  store.save(as(fakeContext(`cache ${id}`)), id, using, state.cut);
const restore = (id: string, using = model, nCtx = 2048) =>
  store.restore(as(fakeContext("")), id, using, nCtx);

const savedPaths = () =>
  fs
    .readdirSync(cacheRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));

describe("context-cache", () => {
  beforeEach(() => {
    fs.rmSync(cacheRoot, { recursive: true, force: true });
    fs.mkdirSync(cacheRoot);
    File.sizes.clear();
    disk.free = 10 * 1024 * MB;
    encryptFails = false;
    buildInfo.number = "1";
  });

  it("restaura o que foi gravado", async () => {
    expect(await save("a")).toBe(true);
    const context = fakeContext("");
    expect(await store.restore(as(context), "a", model, 2048)).toEqual(state);
    expect(context.cache).toBe("cache a");

    expect(await store.restore(as(context), "b", model, 2048)).toBeNull();
    expect(context.cache).toBe("cache a");
  });

  it("recusa arquivo incompatível", async () => {
    const different = [
      { ...model, modelBytes: 485 },
      { ...model, cacheTypeK: "q4_0" },
      { ...model, cacheTypeV: "q4_0" },
    ];
    for (const other of different) {
      await save("a");
      expect(await restore("a", other)).toBeNull();
      expect(savedPaths()).toEqual([]);
    }

    // Both use the same folder
    await save("a", { ...model, modelId: "org/model" });
    expect(await restore("a", { ...model, modelId: "org_model" })).toBeNull();

    await save("a");
    buildInfo.number = "2";
    expect(await restore("a")).toBeNull();
    expect(savedPaths()).toEqual([]);

    await save("a");
    expect(await restore("a", model, 1000)).toEqual(state);
    expect(await restore("a", model, 999)).toBeNull();
    expect(savedPaths()).toEqual([]);
  });

  it("apaga arquivo corrompido", async () => {
    await save("a");
    const [file] = savedPaths();
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const content of [
      JSON.stringify({ ...saved, content: "corrupted" }),
      "not a vault file",
    ]) {
      fs.writeFileSync(file, content);
      expect(await restore("a")).toBeNull();
      expect(savedPaths()).toEqual([]);
    }

    await save("a");
    const incomplete = { ...fakeContext(""), loadedTokens: 0 };
    expect(await store.restore(as(incomplete), "a", model, 2048)).toBeNull();
    expect(incomplete.cache).toBe("");
    expect(savedPaths()).toEqual([]);
  });

  it("respeita o limite de 512 MB", async () => {
    for (const [index, id] of ["oldest", "middle", "newest"].entries()) {
      await save(id);
      const file = savedPaths().find((p) => !File.sizes.has(p))!;
      File.sizes.set(file, 200 * MB);
      fs.utimesSync(file, index + 1, index + 1);
    }
    expect(savedPaths()).toHaveLength(3); // the limit is applied on save

    await save("last");
    expect(savedPaths()).toHaveLength(3);
    expect(await restore("oldest")).toBeNull();
    expect(await restore("middle")).toEqual(state);
    expect(await restore("newest")).toEqual(state);
    expect(await restore("last")).toEqual(state);
  });

  it("mantém o arquivo antigo que acabou de ser usado", async () => {
    for (const [index, id] of ["oldest", "middle", "newest"].entries()) {
      await save(id);
      const file = savedPaths().find((p) => !File.sizes.has(p))!;
      File.sizes.set(file, 200 * MB);
      fs.utimesSync(file, index + 1, index + 1);
    }
    expect(await restore("oldest")).toEqual(state);
    await save("last");
    expect(await restore("middle")).toBeNull();
    expect(await restore("oldest")).toEqual(state);
  });

  it("apaga a gravação que o app não terminou", async () => {
    await save("a");
    const [file] = savedPaths();
    fs.writeFileSync(`${file}.partial`, "half");
    store.clearTemporary();
    expect(savedPaths()).toEqual([file]);
  });

  it("aceita exatamente 512 MB", async () => {
    await save("a");
    const [first] = savedPaths();
    await save("b");
    const second = savedPaths().find((p) => p !== first)!;
    File.sizes.set(first, 256 * MB);
    File.sizes.set(second, 256 * MB);
    await save("b");
    expect(savedPaths()).toHaveLength(2);

    File.sizes.set(first, 256 * MB + 1);
    await save("b");
    expect(savedPaths()).toEqual([second]);
  });

  it("não grava com pouco espaço", async () => {
    disk.free = 1024 * MB - 1;
    expect(await save("a")).toBe(false);
    expect(savedPaths()).toEqual([]);
    disk.free = 1024 * MB;
    expect(await save("a")).toBe(true);
  });

  it("falha ao gravar não lança erro", async () => {
    encryptFails = true;
    expect(await save("a")).toBe(false);
    const broken = as({
      saveSession: () => Promise.reject(new Error("no space")),
    });
    expect(await store.save(broken, "a", model, state.cut)).toBe(false);
    expect(savedPaths()).toEqual([]);
  });

  it("apaga a cópia temporária", async () => {
    const temporary = path.join(cacheRoot, "kv-tmp");
    await save("a");
    expect(fs.existsSync(temporary)).toBe(false);
    await restore("a");
    expect(fs.existsSync(temporary)).toBe(false);

    const [file] = savedPaths();
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...saved, content: "corrupted" }));
    await restore("a");
    encryptFails = true;
    await save("b");
    expect(fs.existsSync(temporary)).toBe(false);
  });

  it("limpa sobras ao iniciar", async () => {
    await save("a");
    fs.mkdirSync(path.join(cacheRoot, "kv-tmp"));
    fs.writeFileSync(path.join(cacheRoot, "kv-tmp", "session"), "conversa");
    store.clearTemporary();
    expect(savedPaths()).toHaveLength(1);
    expect(await restore("a")).toEqual(state);
  });

  it("usa a pasta de cache", async () => {
    await save("conversa-secreta");
    const [file] = savedPaths();
    expect(path.dirname(file)).toBe(path.join(cacheRoot, "kv", "qwen3-0.6b"));
    expect(path.basename(file)).toMatch(/^[0-9a-f]{64}$/);
  });
});
