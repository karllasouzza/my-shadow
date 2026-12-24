import type { Object3D } from "three";
import type { Gato } from "./gato";

export function criarSombra(
  three: typeof import("three"),
  clone: Object3D,
  gato: Gato,
): { atualizar(dt: number): void };
