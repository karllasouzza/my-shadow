import { Captions, type Caption } from "@/features/voice/model/captions";
import { expect, it } from "bun:test";

const PIECE = "Um dois três quatro cinco seis sete oito";

function setup() {
  const seen: Caption[] = [];
  const captions = new Captions((caption) => seen.push(caption));
  return { seen, captions };
}

it("só destaca a frase quando a voz dela começa", () => {
  const { seen, captions } = setup();
  captions.add("Um segundo…");
  expect(seen.at(-1)).toEqual(["", "Um segundo…"]);
  captions.start(100);
  captions.add("Agora sim.");
  expect(seen.at(-1)).toEqual(["Um segundo…", "Agora sim."]);
  captions.start(100);
  expect(seen.at(-1)).toEqual(["Agora sim.", ""]);
  captions.finish();
  expect(seen.at(-1)).toEqual(["Agora sim.", ""]);
});

it("passa para a linha seguinte no tempo real da voz", async () => {
  const { seen, captions } = setup();
  captions.add(PIECE);
  captions.start(300);
  expect(seen.at(-1)).toEqual(["Um dois três quatro cinco", "seis sete oito"]);
  await Bun.sleep(130);
  expect(seen.at(-1)?.[0]).toBe("Um dois três quatro cinco");
  await Bun.sleep(130);
  expect(seen.at(-1)).toEqual(["seis sete oito", ""]);
  // What comes next appears as soon as it is known
  captions.add("Fim.");
  expect(seen.at(-1)).toEqual(["seis sete oito", "Fim."]);
  captions.reset();
});

it("não muda mais depois de interromper", async () => {
  const { seen, captions } = setup();
  captions.add(PIECE);
  captions.start(100);
  captions.reset();
  const before = seen.length;
  await Bun.sleep(120);
  expect(seen).toHaveLength(before);
});

it("para com a voz segurada, e depois espera só o que faltava", async () => {
  const { seen, captions } = setup();
  captions.add(PIECE);
  captions.start(600); // the first line takes about 380
  await Bun.sleep(250);
  captions.hold();
  captions.hold();
  await Bun.sleep(300);
  expect(seen.at(-1)?.[0]).toBe("Um dois três quatro cinco");
  captions.resume();
  await Bun.sleep(220);
  expect(seen.at(-1)?.[0]).toBe("seis sete oito");
  captions.reset();
});
