import { isOOMError } from "@/shared/ai/text-generation/oom-recovery";
import { describe, expect, it } from "bun:test";

describe("isOOMError", () => {
  it.each([
    new Error("std::bad_alloc"),
    new Error("Failed to allocate KV cache"),
    { name: "OutOfMemoryError" },
    { code: "ENOMEM" },
    { errno: -12 },
  ])("reconhece falta de memória: %p", (error) => {
    expect(isOOMError(error)).toBe(true);
  });

  it.each([null, undefined, new Error("arquivo corrompido"), { code: "ENOENT" }])(
    "ignora outros erros: %p",
    (error) => {
      expect(isOOMError(error)).toBe(false);
    },
  );
});
