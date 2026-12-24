import { ESTADOS_CONVERSA } from "@/components/cat/rig/estados-conversa";
import { ESTADOS } from "@/components/cat/rig/gato";
import type { CatState } from "@/components/cat/cat-stage";
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

/** Every state the app asks for; a missing one is a type error here. */
const USED: Record<CatState, true> = {
  presente: true,
  ouvindo: true,
  pensando: true,
  pesquisando: true,
  dormindo: true,
  espelho: true,
  atento: true,
  escutando: true,
  matutando: true,
  falando: true,
  cochilando: true,
};

type Tracks = Record<string, unknown>;
interface Movement {
  ossos?: Tracks;
  rosto?: Tracks;
  escala?: Tracks;
  objetos?: Tracks;
}
interface FullState extends Movement {
  movimentos: Movement[];
}

const states = { ...ESTADOS, ...ESTADOS_CONVERSA } as Record<
  string,
  FullState
>;

function readGltf(name: string) {
  const file = readFileSync(`${process.cwd()}/assets/models/${name}`);
  return JSON.parse(file.toString("utf8", 20, 20 + file.readUInt32LE(12)));
}

// The model and the animations are delivered in separate files, so a new
// version of only one of them must not break the cat.
describe("cat model and animations", () => {
  const cat = readGltf("cat.glb");
  const props = readGltf("cat-props.glb");
  const nodes = new Set(cat.nodes.map((node: { name: string }) => node.name));
  const toys = new Set(props.nodes.map((node: { name: string }) => node.name));
  const controls = new Set(
    cat.meshes.flatMap(
      (mesh: { extras?: { targetNames?: string[] } }) =>
        mesh.extras?.targetNames ?? [],
    ),
  );

  for (const name of Object.keys(USED)) {
    it(`${name} only moves parts that exist`, () => {
      const state = states[name];
      expect(state).toBeDefined();
      const parts = [state, ...state.movimentos];
      const names = (key: keyof Movement) =>
        parts.flatMap((part) => Object.keys(part[key] ?? {}));

      const missing = [
        ...[...names("ossos"), ...names("escala")].filter((n) => !nodes.has(n)),
        ...names("rosto").filter((n) => !controls.has(n)),
        ...names("objetos").filter((n) => !toys.has(n)),
      ];
      expect(missing).toEqual([]);
    });
  }
});
