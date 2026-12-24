import chatState$ from "@/database/chat";
import { invalidateDownloadedModelsCache } from "@/shared/ai/models/downloads";
import {
  autoLoadLastModel,
  getAvailableModels,
  getSelectedModelId,
  loadModel,
  unloadModel,
} from "@/shared/ai/models/loading";
import { GB, MODELS_DIR, native } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";

const ID = "qwen2.5-0.5b-instruct";
const PATH = `${MODELS_DIR}${ID}.gguf`;
const VOICE = "whisper-tiny-pt";

beforeEach(async () => {
  native.reset();
  Object.assign(native.device, { totalMemory: 16 * GB, usedMemory: 2 * GB });
  invalidateDownloadedModelsCache();
  await unloadModel(ID);
  await unloadModel(VOICE);
});

describe("loadModel", () => {
  it.each(["", "modelo-inexistente"])(
    "recusa id fora do catálogo: %p",
    async (id) => {
      native.files.add(`${MODELS_DIR}${id}.gguf`);
      expect(await loadModel(id)).toEqual({
        success: false,
        error: "Modelo não encontrado",
      });
    },
  );

  it("recusa modelo do catálogo que não foi baixado", async () => {
    expect(await loadModel(ID)).toEqual({
      success: false,
      error: "Modelo não baixado",
    });
  });

  it("carrega o arquivo baixado e lembra o último modelo", async () => {
    native.files.add(PATH);
    expect(await loadModel(ID)).toEqual({ success: true });
    expect(native.llama.inits.map((p) => p.model)).toEqual([PATH]);
    expect(getSelectedModelId("gguf")).toBe(ID);
    expect(chatState$.lastModelId.get()).toBe(ID);
  });

  it("carrega modelo de voz no Whisper, sem trocar o de texto", async () => {
    native.files.add(PATH);
    native.files.add(`${MODELS_DIR}${VOICE}.bin`);
    await loadModel(ID);

    expect(await loadModel(VOICE)).toEqual({ success: true });
    expect(native.whisper.inits).toEqual([`${MODELS_DIR}${VOICE}.bin`]);
    expect(native.llama.inits).toHaveLength(1);
    expect(getSelectedModelId("gguf")).toBe(ID);
    expect(getSelectedModelId("bin")).toBe(VOICE);
    expect(chatState$.lastWhisperModelId.get()).toBe(VOICE);
  });

  it("esquece o último modelo ao descarregar", async () => {
    native.files.add(PATH);
    await loadModel(ID);
    expect(await unloadModel(ID)).toEqual({ success: true });
    expect(getSelectedModelId("gguf")).toBeNull();
    expect(chatState$.lastModelId.get()).toBeNull();
  });
});

describe("autoLoadLastModel", () => {
  it("avisa quando não há modelo anterior", async () => {
    expect((await autoLoadLastModel("gguf")).success).toBe(false);
  });

  it("carrega o último modelo usado", async () => {
    native.files.add(PATH);
    chatState$.lastModelId.set(ID);
    expect(await autoLoadLastModel("gguf")).toEqual({ success: true });
    expect(getSelectedModelId("gguf")).toBe(ID);
  });
});

describe("getAvailableModels", () => {
  it("lista só os baixados e marca o que está carregado", async () => {
    native.files.add(PATH);
    native.files.add(`${MODELS_DIR}tinyllama-1.1b.gguf`);
    await loadModel(ID);

    const result = await getAvailableModels();
    if (!result.success) throw new Error(result.error.message);
    expect(result.data.map((m) => [m.id, m.isLoaded])).toEqual([
      [ID, true],
      ["tinyllama-1.1b", false],
    ]);
  });
});
