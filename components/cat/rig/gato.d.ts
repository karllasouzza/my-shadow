import type { Bone, Object3D } from "three";

export interface Estado {
  sombra?: boolean;
}

export interface Gato {
  ossos: Record<string, Bone>;
  objetos: Record<string, Object3D>;
  readonly comSombra: boolean;
  estado(estado: string | Estado): void;
  atualizar(dt: number, vivo?: boolean): void;
}

export const ESTADOS: Record<string, Estado>;
export function criarGato(cena: Object3D, cenaObjetos?: Object3D): Gato;
