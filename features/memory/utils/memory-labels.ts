import {
  MAX_MEMORY_LENGTH,
  normalize,
  type Memory,
  type MemoryFailure,
  type MemoryResult,
  type MemoryStatus,
} from "@/shared/memory";

const DAY_MS = 86_400_000;

const startOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** "hoje", "ontem", "em 20 de dezembro" or "em 20 de dezembro de 2025". */
export function relativeDay(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  // Rounded because a day can last 23 or 25 hours.
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (days === 0) return "hoje";
  if (days === 1) return "ontem";

  const label = date.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
  return `em ${label}`;
}

export function memorySummary(count: number, status: MemoryStatus): string {
  if (status === "unavailable") return "Não consegui abrir agora";
  const saved =
    count === 0
      ? "Nenhuma guardada"
      : count === 1
        ? "1 guardada"
        : `${count} guardadas`;
  return status === "off" ? `${saved}, sem usar nas conversas` : saved;
}

/** Keeps the memories that contain every word typed, in any order. */
export function filterMemories(
  memories: readonly Memory[],
  query: string,
): Memory[] {
  const words = normalize(query).split(" ").filter(Boolean);
  return memories.filter((memory) => {
    const text = normalize(`${memory.text} ${memory.quote}`);
    return words.every((word) => text.includes(word));
  });
}

const FAILURES: Record<MemoryFailure, string> = {
  unavailable:
    "Não consegui abrir as lembranças. Feche e abra o app para tentar de novo.",
  disabled: "As lembranças estão desligadas. Ligue na tela Lembranças.",
  empty: "Escreva o que você quer que eu lembre.",
  too_long: `Encurte para até ${MAX_MEMORY_LENGTH} letras.`,
  full: "A memória está cheia. Apague algo para guardar mais.",
  pinned_full:
    "Não cabe mais nada em toda conversa. Desligue isso em outra lembrança antes.",
  duplicate: "Já tenho uma lembrança igual a essa.",
  not_found: "Essa lembrança não existe mais.",
};

export const failureMessage = (reason: MemoryFailure): string =>
  FAILURES[reason];

export const savedMessage = (
  result: Extract<MemoryResult, { ok: true }>,
): string => (result.updated ? "Eu já lembrava disso." : "Vou lembrar disso.");
