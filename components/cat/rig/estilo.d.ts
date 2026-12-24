import type { Object3D } from "three";

export const APARENCIAS: Record<
  string,
  { nome: { gato: string; gata: string } }
>;

export function vestir(raiz: Object3D, aparencia?: string): void;

export function desenhar(
  three: typeof import("three"),
  raiz: Object3D,
  density?: number,
  aparencia?: string,
): () => void;
