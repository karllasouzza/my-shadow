import { describe, expect, it } from "bun:test";
import { Glob } from "bun";

describe("cat-images", () => {
  it("nenhuma imagem do gato fica guardada no disco, onde sobra de versões antigas", async () => {
    let images = 0;
    for await (const path of new Glob(
      "{app,components,features}/**/*.tsx",
    ).scan()) {
      const source = await Bun.file(path).text();
      if (!source.includes('from "expo-image"')) continue;
      for (const [tag] of source.matchAll(/<Image\b[^]*?\/>/g)) {
        images += 1;
        expect(tag).toContain("{...CAT_IMAGE_CACHE}");
      }
    }
    expect(images).toBeGreaterThan(0);
  });
});
