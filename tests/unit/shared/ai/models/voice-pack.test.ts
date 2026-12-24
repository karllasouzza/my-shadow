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
// Two parts have files with the same name, and each has its own content
const hashes = new Map(
  [
    ...source.matchAll(
      /part:\s*"([^"]+)",\s*name:\s*"([^"]+)"[^}]*?sha256:\s*"([0-9a-f]{64})"/g,
    ),
  ].map(([, part, name, hash]) => [`${part}/${name}`, hash]),
);
mock.module("@/modules/ai-native", () => ({
  // The right content of a file, in this test, is its own name
  async sha256OfFile(path: string) {
    const name = fs.readFileSync(path, "utf8");
    return hashes.get(`${path.split("/").at(-2)}/${name}`) ?? "another";
  },
}));

const pack = await import("@/shared/ai/models/voice-pack");

const files = (part: Parameters<typeof pack.getVoicePath>[0]) =>
  fs.existsSync(pack.getVoicePath(part))
    ? fs.readdirSync(pack.getVoicePath(part)).sort()
    : [];

beforeEach(() => {
  pack.removeVoicePack();
  pack.removeCompactListening();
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

  it("a escuta leve é baixada à parte e escuta no lugar da maior", async () => {
    expect(pack.getListeningModel()).toBeNull();
    await pack.downloadVoicePack();
    const usual = { path: pack.getVoicePath("listening"), isCompact: false };
    expect(pack.getListeningModel()).toEqual(usual);

    requested.length = 0;
    const progress: number[] = [];
    await pack.downloadCompactListening((value) => progress.push(value));
    expect(requested).toHaveLength(4);
    expect(progress.at(-1)).toBe(100);
    expect(pack.COMPACT_LISTENING_BYTES).toBe(135_415_851);
    expect(pack.getListeningModel()).toEqual({
      path: pack.getVoicePath("listening-compact"),
      isCompact: true,
    });

    pack.removeCompactListening();
    expect(pack.getListeningModel()).toEqual(usual);
  });

  it("apagar a voz mantém a escuta leve", async () => {
    await pack.downloadCompactListening();
    await pack.downloadVoicePack();
    pack.removeVoicePack();
    expect(files("speaking")).toEqual([]);
    expect(pack.getListeningModel()?.isCompact).toBe(true);
  });

  it("uma escuta leve incompleta não é usada", async () => {
    goingWrong = { file: "joiner.int8.onnx", how: "content" };
    expect((await pack.downloadCompactListening()).success).toBe(false);
    expect(pack.isCompactListeningDownloaded()).toBe(false);
    expect(pack.getListeningModel()).toBeNull();
  });

  it("não parece baixada quando o app fecha no meio do download", async () => {
    await pack.downloadCompactListening();
    const encoder = `${pack.getVoicePath("listening-compact")}/encoder.int8.onnx`;
    // What stays on the phone when the app is closed at this point
    fs.renameSync(encoder, `${encoder}.partial`);
    expect(pack.isCompactListeningDownloaded()).toBe(false);

    expect((await pack.downloadCompactListening()).success).toBe(true);
    expect(files("listening-compact")).toHaveLength(4);
  });
});
