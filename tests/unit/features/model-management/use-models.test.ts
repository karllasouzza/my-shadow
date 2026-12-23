import { useModels } from "@/features/model-management/view-model/use-models";
import { invalidateDownloadedModelsCache } from "@/shared/ai/manager";
import { MODELS_DIR, native } from "@/tests/helpers/native";
import { renderHook } from "@/tests/helpers/render-hook";
import { beforeEach, describe, expect, it } from "bun:test";

const ID = "tinyllama-1.1b";

describe("useModels", () => {
  beforeEach(() => {
    native.reset();
    invalidateDownloadedModelsCache();
  });

  it("mostra como não baixado o que não está no disco", async () => {
    const hook = await renderHook(useModels);
    expect(hook.result.current.statuses[ID].status).toBe("not-downloaded");
    await hook.unmount();
  });

  it("filtra o catálogo pela busca", async () => {
    const hook = await renderHook(useModels);
    await hook.run(() => hook.result.current.setSearchQuery("tinyllama"));
    expect(hook.result.current.catalog.map((m) => m.id)).toEqual([ID]);
    await hook.unmount();
  });

  // FALHA CONHECIDA: o hook lê as chaves do Result ("success", "data") em vez
  // dos modelos, então nenhum modelo aparece como baixado nesta tela.
  it.failing("mostra como baixado o modelo que está no disco", async () => {
    native.files.add(`${MODELS_DIR}${ID}.gguf`);
    const hook = await renderHook(useModels);
    expect(hook.result.current.downloadedModelIds).toEqual([ID]);
    expect(hook.result.current.statuses[ID].status).toBe("downloaded");
  });
});
