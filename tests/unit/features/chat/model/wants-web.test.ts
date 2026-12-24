import type { ChatMessage } from "@/database/chat/types";
import { wantsWeb } from "@/features/chat/model/wants-web";
import { expect, test } from "bun:test";

const message = (role: "user" | "assistant", content: string) =>
  ({ role, content }) as ChatMessage;

test.each([
  "Pesquisa pra mim sobre gatos pretos",
  "Procura na internet uma receita de pão",
  "Quais as notícias de hoje?",
  "Quem ganhou o jogo ontem?",
  "Quanto custa um celular novo?",
  "Vai chover amanhã?",
  "Resume https://exemplo.com para mim",
])("oferece a busca: %s", (text) => {
  expect(wantsWeb([message("user", text)])).toBe(true);
});

test.each([
  "Me conta uma história de um gato.",
  "Conta uma historinha para eu dormir.",
  "O que eu faço de jantar com ovo, arroz e tomate?",
  "Me explica o que é inflação como se eu tivesse dez anos.",
  "Faz uma lista de compras para o café da manhã.",
  "Me dá três ideias do que fazer no domingo sem gastar.",
  "Tive um dia horrível hoje",
  "Você acha que eu devo procurar outro emprego?",
])("não oferece: %s", (text) => {
  expect(wantsWeb([message("user", text)])).toBe(false);
});

test("continua oferecendo na conversa que já precisou, para não reler tudo", () => {
  const talk = [
    message("user", "Pesquisa o preço do pão"),
    message("assistant", "Achei."),
    message("user", "Me conta uma piada"),
  ];
  expect(wantsWeb(talk)).toBe(true);
});

test("ignora o que a Sombra disse", () => {
  expect(wantsWeb([message("assistant", "Posso pesquisar na internet")])).toBe(
    false,
  );
});
