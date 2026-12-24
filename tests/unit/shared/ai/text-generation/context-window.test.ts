import { describe, expect, it } from "bun:test";
import { fitMessages } from "@/shared/ai/text-generation/context-window";
import type { Message } from "@/shared/ai/text-generation/types";

/** One token per character keeps the sizes readable. */
const count = async (messages: readonly Message[]) =>
  messages.reduce((total, m) => total + m.content.length, 0);
const message = (role: Message["role"], size: number): Message => ({
  role,
  content: "x".repeat(size),
});
const turn = (size: number) => [
  message("user", size / 2),
  message("assistant", size / 2),
];

describe("context-window", () => {
  it("mantém tudo até o limite exato", async () => {
    // 2048 - 512 = 1536
    const fits = [...turn(1000), message("user", 536)];
    expect(await fitMessages(fits, count, 2048, 0)).toEqual({
      messages: fits,
      cut: 0,
    });
    const over = [...turn(1000), message("user", 537)];
    expect((await fitMessages(over, count, 2048, 0))?.cut).toBe(2);
  });

  it("corta turnos completos até a metade", async () => {
    const messages = [
      ...turn(400),
      ...turn(400),
      ...turn(400),
      ...turn(400),
      message("user", 100),
    ];
    const fit = await fitMessages(messages, count, 2048, 0);

    // 900 tokens is the largest suffix of whole turns within 1024
    expect(fit?.cut).toBe(4);
    expect(fit?.messages).toEqual(messages.slice(4));
    expect(fit?.messages[0].role).toBe("user");
  });

  it("corta resultados de ferramenta junto com o turno", async () => {
    const messages = [
      message("user", 100),
      message("assistant", 100),
      message("tool", 1300),
      message("assistant", 100),
      message("user", 100),
    ];
    expect((await fitMessages(messages, count, 2048, 0))?.cut).toBe(4);
  });

  it("mantém o ponto de corte", async () => {
    const messages = [
      ...turn(400),
      ...turn(400),
      ...turn(400),
      ...turn(400),
      message("user", 100),
    ];
    const first = await fitMessages(messages, count, 2048, 0);
    const next = [...messages, message("assistant", 100), message("user", 536)];
    expect((await fitMessages(next, count, 2048, first!.cut))?.cut).toBe(4);

    const over = [...messages, message("assistant", 100), message("user", 537)];
    expect((await fitMessages(over, count, 2048, first!.cut))?.cut).toBe(8);
  });

  it("recomeça quando a conversa ficou menor que o corte", async () => {
    const messages = [message("user", 10)];
    expect((await fitMessages(messages, count, 2048, 4))?.cut).toBe(0);
  });

  it("mantém sistema e última mensagem", async () => {
    const system = message("system", 300);
    const last = message("user", 900);
    const fit = await fitMessages([system, ...turn(800), last], count, 2048, 0);
    expect(fit).toEqual({ messages: [system, last], cut: 2 });
  });

  it("recusa mensagem longa demais", async () => {
    const exact = [...turn(100), message("user", 1536)];
    expect((await fitMessages(exact, count, 2048, 0))?.cut).toBe(2);
    const over = [...turn(100), message("user", 1537)];
    expect(await fitMessages(over, count, 2048, 0)).toBeNull();
  });

  it("aceita mensagens com o contexto mínimo de 512 tokens", async () => {
    const fits = [message("user", 256)];
    expect((await fitMessages(fits, count, 512, 0))?.cut).toBe(0);
  });

  it("deixa metade do contexto livre para uma resposta longa", async () => {
    const messages = [...turn(1000), message("user", 100)];
    expect((await fitMessages(messages, count, 2048, 0))?.cut).toBe(0);
    expect((await fitMessages(messages, count, 2048, 0, 1024))?.cut).toBe(2);
  });

  it("não altera a conversa", async () => {
    const messages = [...turn(1000), ...turn(1000), message("user", 100)];
    const copy = structuredClone(messages);
    await fitMessages(messages, count, 2048, 0);
    expect(messages).toEqual(copy);
  });
});
