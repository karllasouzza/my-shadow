import { beforeEach, describe, expect, it, mock } from "bun:test";
import fs from "node:fs";
import * as fileSystem from "../../../../helpers/file-system";

const { disk } = fileSystem;
const GB = 1024 ** 3;

const requested: string[] = [];
let goingWrong: { file: string; how: "content" | "connection" } | null = null;

const nameIn = (url: string) => url.split("/").at(-1)!;

mock.module("expo-file-system", () => fileSystem);
mock.module("expo-file-system/legacy", () => ({
  createDownloadResumable: (
    url: string,
    target: string,
    _options: object,
    onProgress: (event: { totalBytesWritten: number }) => void,
  ) => ({
    async downloadAsync() {
      const name = nameIn(url);
      requested.push(name);
      const isWrong = goingWrong?.file === name;
      onProgress({ totalBytesWritten: 1000 });
      fs.writeFileSync(target.replace("file://", ""), isWrong ? "x" : name);
      if (isWrong && goingWrong?.how === "connection") throw new Error("lost");
      return { status: 200, uri: target };
    },
  }),
}));
mock.module("@/shared/ai/text-generation", () => ({ getTextEngine() {} }));
mock.module("@/shared/ai/log", () => ({
  aiDebug() {},
  aiInfo() {},
  aiError() {},
}));

const source = fs.readFileSync("shared/ai/models/voice-pack.ts", "utf8");
const hashes = new Map(
  [
    ...source.matchAll(/name:\s*"([^"]+)"[^}]*?sha256:\s*"([0-9a-f]{64})"/g),
  ].map(([, name, hash]) => [name, hash]),
);
mock.module("@/modules/ai-native", () => ({
  // The right content of a file, in this test, is its own name
  async sha256OfFile(path: string) {
    const name = fs.readFileSync(path, "utf8");
    return hashes.get(name) ?? "another";
  },
}));

const pack = await import("@/shared/ai/models/voice-pack");

const files = (part: "listening" | "speaking") =>
  fs.existsSync(pack.getVoicePath(part))
    ? fs.readdirSync(pack.getVoicePath(part)).sort()
    : [];

beforeEach(() => {
  pack.removeVoicePack();
  requested.length = 0;
  goingWrong = null;
  disk.free = 100 * GB;
});

describe("voice-pack", () => {
  it("soma o tamanho dos arquivos", async () => {
    expect(pack.VOICE_PACK_BYTES).toBe(815_774_540);
    const progress: number[] = [];

    const result = await pack.downloadVoicePack((value) =>
      progress.push(value),
    );

    expect(result.success).toBe(true);
    expect(requested).toHaveLength(11);
    expect(files("listening")).toHaveLength(4);
    expect(files("speaking")).toHaveLength(7);
    expect(pack.isVoicePackDownloaded()).toBe(true);
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(100);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
  });

  it("confere o SHA-256 antes de usar", async () => {
    goingWrong = { file: "voice.bin", how: "content" };

    await pack.downloadVoicePack();

    expect(files("speaking")).not.toContain("voice.bin");
    expect(pack.isVoicePackDownloaded()).toBe(false);
  });

  it("apaga o arquivo com erro", async () => {
    goingWrong = { file: "encoder.int8.onnx", how: "content" };

    const result = await pack.downloadVoicePack();

    expect(result).toMatchObject({
      success: false,
      error: { message: "O download veio com erro. Tente de novo." },
    });
    expect(files("listening")).toEqual([]);
  });

  it("baixa só o que falta", async () => {
    goingWrong = { file: "tts.json", how: "connection" };
    expect((await pack.downloadVoicePack()).success).toBe(false);
    const kept = [...files("listening"), ...files("speaking")];
    expect(kept.some((name) => name.endsWith(".partial"))).toBe(false);
    requested.length = 0;
    goingWrong = null;

    expect((await pack.downloadVoicePack()).success).toBe(true);

    expect(kept.length).toBeGreaterThan(0);
    expect(requested).toHaveLength(11 - kept.length);
    expect(requested.filter((name) => kept.includes(name))).toEqual([]);
  });

  it("avisa quando falta espaço", async () => {
    const needed = pack.VOICE_PACK_BYTES + GB;
    disk.free = needed - 10 * 1024 ** 2;

    expect(await pack.downloadVoicePack()).toMatchObject({
      success: false,
      error: {
        message: "Falta espaço no celular. Libere 10 MB e tente de novo.",
      },
    });
    expect(requested).toEqual([]);

    disk.free = needed;
    expect((await pack.downloadVoicePack()).success).toBe(true);
  });

  it("apaga todos os arquivos", async () => {
    await pack.downloadVoicePack();

    pack.removeVoicePack();

    expect(files("listening")).toEqual([]);
    expect(files("speaking")).toEqual([]);
    expect(pack.isVoicePackDownloaded()).toBe(false);
  });

  it("não baixa duas vezes ao mesmo tempo", async () => {
    await Promise.all([pack.downloadVoicePack(), pack.downloadVoicePack()]);
    expect(requested).toHaveLength(11);
  });

  it("usa a escuta em teste só com todos os arquivos, e volta à do pacote", async () => {
    const usual = { path: pack.getVoicePath("listening"), isTrial: false };
    expect(pack.getListeningModel()).toEqual(usual);

    const source = fs.mkdtempSync(`${fileSystem.cacheRoot}/trial-`);
    const names = pack.VOICE_PACK_FILES.filter(
      ({ part }) => part === "listening",
    ).map(({ name }) => name);
    for (const name of names) fs.writeFileSync(`${source}/${name}`, name);
    pack.setTrialListening(source);
    const { path, isTrial } = pack.getListeningModel();
    expect(isTrial).toBe(true);
    expect(fs.readdirSync(path).sort()).toEqual([...names].sort());

    fs.rmSync(`${path}/${names[0]}`);
    expect(pack.getListeningModel()).toEqual(usual);
    pack.setTrialListening(null);
    expect(fs.existsSync(path)).toBe(false);
  });

  it("o download nunca traz a escuta em teste", async () => {
    await pack.downloadVoicePack();
    expect(pack.getListeningModel().isTrial).toBe(false);
  });
});
