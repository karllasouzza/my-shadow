import { describe, expect, test } from "bun:test";
import {
  parseChatRequest,
  questionIn,
  writingPrompt,
} from "@/features/chat/model/chat-request";

const DOCUMENTS = [
  { id: "conto", title: "O gato do farol", conversationId: "c1" },
  { id: "compras", title: "Lista de compras", conversationId: "c1" },
  { id: "viagem", title: "Plano da viagem", conversationId: "c2" },
];
const parse = (text: string, documents = DOCUMENTS) =>
  parseChatRequest(text, documents, "c1");

describe("arquivos do celular", () => {
  test.each([
    [
      "procure nos meus arquivos o contrato de aluguel e diga a multa por atraso",
      "nos meus o contrato de aluguel e a multa por atraso",
    ],
    [
      "Qual remédio a veterinária pediu para o gato? Procure nos meus arquivos",
      "qual remedio a veterinaria pediu para o gato nos meus",
    ],
    ["ache o pdf do boleto da escola", "o pdf do boleto da escola"],
    ["Procura no meu celular a carta da escola", "no meu a carta da escola"],
  ])("%s", (text, query) => {
    expect(parse(text)).toEqual({ kind: "find_in_files", query });
  });

  test("lê um arquivo pelo nome, com o assunto da pergunta", () => {
    expect(
      parse(
        "leia o arquivo gastos_teste.xlsx e diga quanto gastei no mercado em fevereiro",
      ),
    ).toEqual({
      kind: "read_file",
      name: "gastos_teste.xlsx",
      about: "o e quanto gastei no mercado em fevereiro",
    });
    expect(parse("leia receita_teste.csv")).toMatchObject({
      kind: "read_file",
      name: "receita_teste.csv",
    });
  });
});

describe("documentos que já existem", () => {
  test.each([
    ["Leia o documento Lista de compras.", "show_document", "compras"],
    ["Abra o plano da viagem", "show_document", "viagem"],
    [
      "O que o documento Plano da viagem diz sobre o hotel?",
      "ask_document",
      "viagem",
    ],
    [
      "Continue a história do documento O gato do farol e guarde a continuação.",
      "continue_document",
      "conto",
    ],
    ["continue a história", "continue_document", "conto"],
    [
      "Acrescente um final feliz no documento O gato do farol",
      "continue_document",
      "conto",
    ],
  ])("%s", (text, kind, id) => {
    expect(parse(text)).toEqual({ kind, id } as never);
  });

  test.each([
    "No documento Lista de compras, troque leite por café.",
    "Troque leite por café na lista de compras",
    "troca leite por café na minha lista de compras",
  ])("%s", (text) => {
    expect(parse(text)).toEqual({
      kind: "replace_in_document",
      id: "compras",
      find: "leite",
      text: "café",
    });
  });

  test.each([
    "Acrescente arroz no documento Lista de compras.",
    "adicione arroz à lista de compras",
    "Coloque arroz na minha lista de compras",
  ])("%s", (text) => {
    expect(parse(text)).toEqual({
      kind: "add_to_document",
      id: "compras",
      text: "arroz",
    });
  });

  test("mostra os títulos e avisa quando não há documento", () => {
    expect(parse("Quais documentos você tem guardados?")).toEqual({
      kind: "list_documents",
    });
    expect(parse("leia o documento", [])).toEqual({ kind: "missing_document" });
  });
});

describe("documentos novos", () => {
  test.each([
    [
      "Escreva uma história curta sobre um gato que vai à lua e guarde em um documento.",
      "História curta sobre um gato que vai à lua",
    ],
    [
      "Faça um resumo desta conversa e guarde em um documento.",
      "Resumo da conversa",
    ],
    [
      "Crie um documento chamado Metas de janeiro com três ideias",
      "Metas de janeiro",
    ],
    ["Crie um documento com três ideias de presente", null],
  ])("%s", (text, title) => {
    expect(parse(text, [])).toEqual({ kind: "save_answer", title });
  });

  test("guarda palavra por palavra o que a pessoa ditou", () => {
    expect(
      parse(
        "Anote em um documento a minha lista de compras: leite, ovos e pão.",
        [],
      ),
    ).toEqual({
      kind: "save_note",
      title: "Lista de compras",
      text: "leite, ovos e pão",
    });
    expect(parse("Anota aí que preciso ligar para a Beatriz")).toEqual({
      kind: "save_note",
      title: "Anotações",
      text: "preciso ligar para a Beatriz",
    });
  });

  test.each(["guarde isso", "Salve a sua resposta em um documento"])(
    "%s",
    (text) => expect(parse(text)).toEqual({ kind: "save_last_answer" }),
  );
});

test("a pesquisa na internet não vira busca nos arquivos", () => {
  expect(parse("Pesquise na internet o preço do arquivo de aço")).toEqual({
    kind: "search_web",
    query: "o preço do arquivo de aço",
  });
  expect(parse("Pesquise nos meus arquivos o contrato")).toMatchObject({
    kind: "find_in_files",
  });
});

test.each([
  "oi, tudo bem?",
  "Me conte em duas frases uma história sobre o mar.",
  "Escreva uma lista de três ideias para o fim de semana",
  "Minha mãe guarda uma lista de tudo o que eu fiz de errado",
  "Achei um gato na rua hoje",
  "Estou pensando em mudar de emprego por causa do meu chefe",
  "Perdi meu celular e estou triste",
  "Continue, por favor",
  "Preciso renovar meu documento de identidade",
  "Quero ler mais, mas toda noite acabo no celular.",
])("não é um pedido para o app: %s", (text) => {
  expect(parse(text)).toBeNull();
});

test.each([
  [
    "Qual a multa por atraso no contrato? Procure nos meus arquivos.",
    "Qual a multa por atraso no contrato?",
  ],
  [
    "leia o arquivo gastos_teste.xlsx e diga quanto gastei em fevereiro",
    "diga quanto gastei em fevereiro",
  ],
  ["ache o pdf do boleto", "ache o pdf do boleto"],
])("a pergunta ao modelo vai sem o que o app já fez: %s", (text, question) => {
  expect(questionIn(text)).toBe(question);
});

test("o modelo não fica sabendo que o app guarda o texto", () => {
  for (const text of [
    "Escreva uma história sobre a lua e guarde em um documento.",
    "Crie um documento com ideias de presente",
    "Guarde em um documento uma receita de bolo",
  ]) {
    expect(writingPrompt(text)).not.toMatch(/guard|documento/i);
  }
});
