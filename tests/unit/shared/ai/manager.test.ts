import {
  _clearActiveDownloadsForTesting,
  cancelDownload,
  downloadModelById,
  getDownloadedModels,
  getDownloadProgress,
  getModelLocalPath,
  invalidateDownloadedModelsCache,
  isModelDownloaded,
  removeDownloadedModel,
} from "@/shared/ai/manager";
import { MODELS_DIR, native, settle } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";
import * as fc from "fast-check";

function reset() {
  native.reset();
  _clearActiveDownloadsForTesting();
  invalidateDownloadedModelsCache();
}

const modelId = fc.stringMatching(/^[a-z0-9-]{1,15}$/);
const link = (id: string) => `https://example.com/${id}.gguf`;

beforeEach(reset);

describe("downloadModelById", () => {
  it("informa progresso que nunca diminui e termina em 100", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: 0, max: 1000 }), {
          minLength: 1,
          maxLength: 15,
        }),
        async (bytes) => {
          reset();
          const seen: number[] = [];
          const download = downloadModelById("m", link("m"), "gguf", (info) =>
            seen.push(info.progress),
          );
          await settle();

          const sorted = [...bytes].sort((a, b) => a - b);
          const total = Math.max(...sorted, 1);
          for (const written of sorted) {
            native.downloads[0].progress(written, total);
          }
          native.downloads[0].finish();
          await download;

          expect(seen).toEqual([...seen].sort((a, b) => a - b));
          expect(seen.at(-1)).toBe(100);
        },
      ),
      { numRuns: 30 },
    );
  });

  it("mantém independentes os downloads de modelos diferentes", async () => {
    const a = downloadModelById("a", link("a"), "gguf");
    const b = downloadModelById("b", link("b"), "bin");
    await settle();
    expect(native.downloads).toHaveLength(2);

    native.downloads[0].fail(new Error("sem rede"));
    native.downloads[1].finish();

    expect((await a).success).toBe(false);
    expect(await b).toEqual({ success: true, data: `${MODELS_DIR}b.bin` });
  });

  it("não baixa de novo um modelo que já está no disco", async () => {
    native.files.add(`${MODELS_DIR}m.gguf`);
    const result = await downloadModelById("m", link("m"), "gguf");
    expect(result).toEqual({ success: true, data: `${MODELS_DIR}m.gguf` });
    expect(native.downloads).toHaveLength(0);
  });

  it("devolve STORAGE_ERROR quando o download falha", async () => {
    const download = downloadModelById("m", link("m"), "gguf");
    await settle();
    native.downloads[0].fail(new Error("sem rede"));
    expect(await download).toMatchObject({
      success: false,
      error: { code: "STORAGE_ERROR" },
    });
  });

  it("reaproveita um download em andamento do mesmo modelo", async () => {
    const requests = [1, 2, 3].map(() =>
      downloadModelById("m", link("m"), "gguf"),
    );
    await settle();
    expect(native.downloads).toHaveLength(1);

    native.downloads[0].finish();
    for (const result of await Promise.all(requests)) {
      expect(result).toEqual({ success: true, data: `${MODELS_DIR}m.gguf` });
    }
  });

  it("informa o progresso só enquanto o download está ativo", async () => {
    const a = downloadModelById("a", link("a"), "gguf");
    const b = downloadModelById("b", link("b"), "bin");
    await settle();
    native.downloads[1].progress(30, 100);
    native.downloads[0].finish();
    await a;

    expect(getDownloadProgress("a")).toBeNull();
    expect(getDownloadProgress("b")).toBe(30);
    native.downloads[1].finish();
    await b;
  });

  it("cancelar apaga o arquivo parcial e permite baixar de novo", async () => {
    const download = downloadModelById("m", link("m"), "gguf");
    await settle();
    native.files.add(`${MODELS_DIR}m.gguf`);
    await cancelDownload("m");
    native.downloads[0].fail(new Error("cancelado"));

    expect((await download).success).toBe(false);
    expect(native.files.has(`${MODELS_DIR}m.gguf`)).toBe(false);
    expect(getDownloadProgress("m")).toBeNull();
  });
});

describe("modelos baixados", () => {
  it("lista exatamente os .gguf e .bin do disco", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uniqueArray(
          fc.record({
            modelId,
            modelType: fc.constantFrom("gguf" as const, "bin" as const),
          }),
          { maxLength: 5, selector: (m) => m.modelId },
        ),
        async (models) => {
          reset();
          native.files.add(`${MODELS_DIR}leia-me.txt`);
          const expected = models.map((m) => ({
            ...m,
            localPath: `${MODELS_DIR}${m.modelId}.${m.modelType}`,
          }));
          for (const { localPath } of expected) native.files.add(localPath);

          expect(await getDownloadedModels()).toEqual({
            success: true,
            data: Object.fromEntries(expected.map((m) => [m.modelId, m])),
          });
        },
      ),
      { numRuns: 50 },
    );
  });

  it("devolve lista vazia quando a pasta de modelos não existe", async () => {
    expect(await getDownloadedModels()).toEqual({ success: true, data: {} });
  });

  it("remove o arquivo e deixa de listar o modelo", async () => {
    native.files.add(`${MODELS_DIR}m.gguf`);
    expect(await isModelDownloaded("m")).toBe(true);
    expect(await getModelLocalPath("m")).toBe(`${MODELS_DIR}m.gguf`);

    expect((await removeDownloadedModel("m")).success).toBe(true);

    expect(await isModelDownloaded("m")).toBe(false);
    expect(await getModelLocalPath("m")).toBeNull();
  });
});
