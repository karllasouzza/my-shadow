import type { Object3D } from "three";

export function desenhar(
  three: typeof import("three"),
  raiz: Object3D,
  density?: number,
): () => void;
