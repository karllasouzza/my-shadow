import type { ChatMessage } from "@/database/chat/types";
import { wantsFiles } from "@/features/chat/model/wants-files";
import { expect, test } from "bun:test";

const message = (role: "user" | "assistant", content: string) =>
  ({ role, content }) as ChatMessage;

test.each([
  "Tem algum PDF sobre o aluguel?",
  "O que diz a planilha de gastos?",
  "Você consegue ler os arquivos do celular?",
  "Me ajuda com o documento do banco",
])("oferece os arquivos: %s", (text) => {
  expect(wantsFiles([message("user", text)])).toBe(true);
});

test.each([
  "Me conta uma historia comprida de um gato",
  "Tive um dia horrível hoje",
  "Escreve uma mensagem para a minha chefe",
])("não oferece: %s", (text) => {
  expect(wantsFiles([message("user", text)])).toBe(false);
});

test("continua oferecendo na conversa que já precisou", () => {
  const talk = [
    message("user", "Procura o PDF do aluguel"),
    message("assistant", "Achei."),
    message("user", "E quando vence?"),
  ];
  expect(wantsFiles(talk)).toBe(true);
  expect(wantsFiles([message("assistant", "Leio seus arquivos")])).toBe(false);
});
