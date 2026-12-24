import { Captions, type Caption } from "@/features/voice/model/captions";
import { expect, it } from "bun:test";

it("passa para a linha seguinte enquanto o trecho é dito", async () => {
  const seen: Caption[] = [];
  const captions = new Captions((caption) => seen.push(caption));
  captions.add("Um dois três quatro cinco seis sete oito");
  captions.start();
  expect(seen.at(-1)).toEqual(["Um dois três quatro cinco", "seis sete oito"]);
  await Bun.sleep(1_750);
  expect(seen.at(-1)).toEqual(["seis sete oito", ""]);
  // What comes next appears as soon as it is known
  captions.add("Fim.");
  expect(seen.at(-1)).toEqual(["seis sete oito", "Fim."]);
  captions.reset();
});

it("não muda mais depois de interromper", async () => {
  let changes = 0;
  const captions = new Captions(() => (changes += 1));
  captions.add("Um dois três quatro cinco seis sete oito");
  captions.start();
  captions.reset();
  const before = changes;
  await Bun.sleep(1_750);
  expect(changes).toBe(before);
});

it("para na linha enquanto a voz está segurada, e depois segue", async () => {
  const seen: Caption[] = [];
  const captions = new Captions((caption) => seen.push(caption));
  captions.add("Um dois três quatro cinco seis sete oito");
  captions.start();
  captions.hold();
  await Bun.sleep(1_750);
  expect(seen.at(-1)?.[0]).toBe("Um dois três quatro cinco");
  captions.resume();
  await Bun.sleep(1_750);
  expect(seen.at(-1)?.[0]).toBe("seis sete oito");
  captions.reset();
});
