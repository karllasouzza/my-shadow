import type { RuntimeConfig } from "./types";

export function isLikelyOOMError(error: unknown): boolean {
  if (!error) return false;
  try {
    const anyErr = error as any;
    const name = (anyErr?.name ?? "").toString().toLowerCase();
    const message = (anyErr?.message ?? "").toString().toLowerCase();
    const code = (anyErr?.code ?? "").toString();
    const errno = anyErr?.errno;

    // Common native / C++ / runtime substrings that indicate OOM
    const patterns = [
      "out of memory",
      "out_of_memory",
      "outofmemory",
      "oom",
      "bad_alloc",
      "std::bad_alloc",
      "failed to allocate",
      "allocation failed",
      "cannot allocate memory",
      "memory exhausted",
      "enomem",
    ];

    for (const p of patterns) {
      if (name.includes(p) || message.includes(p)) return true;
    }

    // Check well-known codes/errors for OOM
    if (code === "ENOMEM" || code.toLowerCase() === "enomem") return true;
    if (errno === "ENOMEM" || errno === -12) return true;
  } catch {
    // ignore parsing failures
  }
  return false;
}

/** Abaixo disso, reduzir o contexto deixa o modelo inutilizável. */
export const MIN_N_CTX = 512;

/**
 * Configuração para recarregar o modelo depois de uma falta de memória, com
 * metade do contexto. Retorna null quando o contexto já está no mínimo.
 */
export function degradeConfigForOOM(
  config: RuntimeConfig,
): RuntimeConfig | null {
  const n_ctx = Math.max(MIN_N_CTX, Math.floor(config.n_ctx / 2));
  return n_ctx < config.n_ctx ? { ...config, n_ctx } : null;
}
