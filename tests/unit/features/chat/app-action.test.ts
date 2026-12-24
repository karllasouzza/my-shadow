import { beforeEach, describe, expect, mock, test } from "bun:test";

mock.module("react-native-mmkv", () => ({
  createMMKV: () => ({
    isEncrypted: true,
    getAllKeys: () => [],
    set: () => {},
    remove: () => {},
  }),
}));
mock.module("@/database/vault", () => ({
  getOrCreateVault: () => ({ storageId: "d", encryptionKey: "k" }),
}));
mock.module("@/shared/random-id", () => ({
  generateUUID: () => crypto.randomUUID(),
}));

let toolResult: unknown;
const runChatTool = mock(async (_name: string, _params: unknown) => toolResult);
mock.module("@/features/chat/model/chat-tools", () => ({
  canReadFiles: true,
  runChatTool,
}));

const { needsNoModel, runAppAction } =
  await import("@/features/chat/model/app-action");
const docs = await import("@/shared/documents");

const ask = (text: string, before: { role: string; content: string }[] = []) =>
  runAppAction([...before, { role: "user", content: text }], "c1");

function create(title: string, text: string) {
  const result = docs.createDocument({ title, text, conversationId: "c1" });
  if (!result.ok) throw new Error(result.reason);
  return result.document.id;
}

beforeEach(() => {
  for (const { id } of docs.listDocuments()) docs.deleteDocument(id);
  runChatTool.mockClear();
});

test("uma conversa comum segue para o modelo", async () => {
  expect(await ask("oi, tudo bem?")).toBeNull();
});

describe("arquivos", () => {
  test("o modelo recebe o trecho achado e o pedido", async () => {
    toolResult = {
      success: true,
      data: {
        files: [
          {
            name: "contrato.docx",
            modified: "1/12/2026",
            excerpt: "Multa: 7%",
          },
        ],
      },
    };
    const action = await ask("procure nos meus arquivos a multa do contrato");
    expect(runChatTool.mock.calls[0][0]).toBe("search_files");
    expect(action).toMatchObject({ kind: "ask_model" });
    const { prompt } = action as { prompt: string };
    expect(prompt).toContain("contrato.docx");
    expect(prompt).toContain("Multa: 7%");
    expect(prompt).toEndWith("Pedido: a multa do contrato");
    // The person can check the answer, even when the model changes a number.
    expect((action as { ending: string }).ending).toBe(
      "\n\n> Multa: 7%\n\n_Arquivo: contrato.docx_",
    );
  });

  test("em uma planilha, o trecho é a linha certa, com o cabeçalho", async () => {
    toolResult = {
      success: true,
      data: {
        name: "gastos.xlsx",
        text: "Gastos\nMês | Mercado\njaneiro | 812\nfevereiro | 933",
        parts: 1,
      },
    };
    const action = await ask(
      "leia gastos.xlsx e diga quanto gastei no mercado em fevereiro",
    );
    expect((action as { ending: string }).ending).toBe(
      "\n\n> Mês | Mercado  \n> fevereiro | 933\n\n_Arquivo: gastos.xlsx_",
    );
  });

  test("sobre saúde, mostra o trecho sem o modelo", async () => {
    toolResult = {
      success: true,
      data: { files: [{ name: "receita.pdf", excerpt: "Zuripex\n1 por dia" }] },
    };
    const messages = [
      { role: "user", content: "qual o remédio? procure nos meus arquivos" },
    ];
    expect(needsNoModel(messages, "c1")).toBe(true);
    const action = await runAppAction(messages, "c1", true);
    expect(action).toMatchObject({ kind: "answer" });
    expect((action as { text: string }).text).toContain(
      "> Zuripex  \n> 1 por dia\n\n_Arquivo: receita.pdf_",
    );
    for (const content of [
      "posso tomar ibuprofeno?",
      "escreva um texto sobre dor e guarde em um documento",
    ]) {
      expect(needsNoModel([{ role: "user", content }], "c1")).toBe(false);
    }
  });

  test("só ler um arquivo não passa pelo modelo", async () => {
    toolResult = {
      success: true,
      data: { name: "receita.csv", text: "Maracujá;3", parts: 1 },
    };
    expect(await ask("leia receita.csv")).toMatchObject({
      kind: "answer",
      text: "Maracujá;3\n\n_Arquivo: receita.csv_",
    });
  });

  test("o app responde quando não acha ou quando a pessoa recusa", async () => {
    toolResult = { success: true, data: { files: [] } };
    expect(await ask("ache o pdf do boleto")).toMatchObject({ kind: "answer" });
    toolResult = { success: false, errorCode: "USER_DECLINED" };
    const action = await ask("ache o pdf do boleto");
    expect((action as { text: string }).text).toContain("não abri nenhum");
  });
});

describe("documentos", () => {
  test("o modelo escreve, e o app guarda só no fim", async () => {
    const action = await ask("Escreva um conto e guarde em um documento");
    if (action?.kind !== "ask_model") throw new Error("não perguntou");
    expect(docs.listDocuments()).toEqual([]);
    const ids = action.onAnswer!("Era uma vez um gato.");
    expect(docs.getDocument(ids[0])).toMatchObject({
      title: "Conto",
      text: "Era uma vez um gato.",
      conversationId: "c1",
    });
  });

  test("o resumo guarda o que a pessoa contou, sem o modelo", async () => {
    const request = "Faça um resumo desta conversa e guarde em um documento.";
    expect(await ask(request)).toEqual({
      kind: "answer",
      text: "Ainda não há o que resumir nesta conversa.",
      documentIds: undefined,
    });
    await ask(request, [
      { role: "user", content: "Apresentei o projeto! A Bia me ajudou." },
      { role: "assistant", content: "E o orçamento?" },
      { role: "user", content: "Ainda não. Preciso marcar o dentista." },
      { role: "user", content: "quais documentos você tem?" },
    ]);
    expect(docs.listDocuments()[0]).toMatchObject({
      title: "Resumo da conversa",
      text: "O que você contou, com as suas palavras:\n\n- Apresentei o projeto!\n- A Bia me ajudou.\n- Preciso marcar o dentista.",
    });
  });

  test("continuar acrescenta, sem mexer no que já existe", async () => {
    const id = create("O farol", "Parte um.");
    const action = await ask("continue a história do documento O farol");
    if (action?.kind !== "ask_model") throw new Error("não perguntou");
    expect(action.prompt).toContain("Parte um.");
    action.onAnswer!("Parte dois.");
    expect(docs.getDocument(id)?.text).toBe("Parte um.\n\nParte dois.");
  });

  test("troca e acrescenta sem o modelo", async () => {
    const id = create("Lista de compras", "Leite\npão");
    await ask("troque leite por café na lista de compras");
    await ask("acrescente arroz na lista de compras");
    expect(docs.getDocument(id)?.text).toBe("café\npão\narroz");
  });

  test("não diz que trocou o que não está no documento", async () => {
    create("Lista de compras", "pão");
    const action = await ask("troque leite por café na lista de compras");
    expect((action as { text: string }).text).toBe(
      "Não achei esse trecho no documento.",
    );
  });

  test("diz os títulos no texto, e quantos ficaram de fora", async () => {
    create("Conto", "a");
    const list = async () =>
      ((await ask("quais documentos você tem?")) as { text: string }).text;
    expect(await list()).toBe("Tenho 1 documento guardado: “Conto”.");
    for (let n = 0; n < 9; n++) create(`Nota ${n}`, "a");
    expect(await list()).toStartWith("Tenho 10 documentos guardados: “");
    expect(await list()).toEndWith("” e mais 2.");
  });

  test("guarda a última resposta", async () => {
    const before = [{ role: "assistant", content: "Beba água.\nDurma cedo." }];
    const action = await ask("guarde isso", before);
    expect(action).toMatchObject({ kind: "answer" });
    expect(docs.listDocuments()[0]).toMatchObject({
      title: "Beba água.",
      text: "Beba água.\nDurma cedo.",
    });
  });
});
