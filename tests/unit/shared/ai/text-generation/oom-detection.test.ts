import { isLikelyOOMError } from "@/shared/ai/text-generation/oom-detection";
import { describe, expect, it } from "bun:test";

describe("isLikelyOOMError", () => {
  it.each([
    new Error("std::bad_alloc"),
    new Error("Failed to allocate KV cache"),
    { name: "OutOfMemoryError" },
    { code: "ENOMEM" },
    { errno: -12 },
  ])("reconhece falta de memória: %p", (error) => {
    expect(isLikelyOOMError(error)).toBe(true);
  });

  it.each([null, undefined, new Error("arquivo corrompido"), { code: "ENOENT" }])(
    "ignora outros erros: %p",
    (error) => {
      expect(isLikelyOOMError(error)).toBe(false);
    },
  );
});
