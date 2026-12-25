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
/** What each address answers. The others do not open. */
let pages: Record<string, unknown> = {};
const runChatTool = mock(async (name: string, params: unknown) =>
  name === "read_page"
    ? (pages[(params as { url: string }).url] ?? { success: false })
    : toolResult,
);
mock.module("@/features/chat/model/chat-tools", () => ({
  canReadFiles: true,
  runChatTool,
}));

const on = { web: true, files: true };
mock.module("@/shared/abilities", () => ({
  isAbilityOn: (ability: keyof typeof on) => on[ability],
}));

const { isOnlyConversation, needsNoModel, runAppAction } =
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
  pages = {};
});

test("uma conversa comum segue para o modelo", async () => {
  expect(await ask("oi, tudo bem?")).toBeNull();
});

test("sabe se há algo a fazer sem fazer nada", () => {
  const isPlain = (content: string) =>
    isOnlyConversation([{ role: "user", content }], "c1");
  expect(isPlain("Hoje foi um dia longo.")).toBe(true);
  expect(isPlain("Pesquisa na internet uma receita de pão.")).toBe(false);
  expect(isPlain("Qual é o meu nome?")).toBe(false);
  expect(isPlain("Anota que amanhã tem prova.")).toBe(false);
  expect(runChatTool).not.toHaveBeenCalled();
  expect(docs.listDocuments()).toEqual([]);
});

const endingOf = (action: unknown, written: string) =>
  (action as { ending: (answer: string) => string }).ending(written);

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
    expect(endingOf(action, "Achei.")).toBe(
      "\n\n> Multa: 7%\n\n_Arquivo: contrato.docx_",
    );
    // The model only copied the excerpt.
    expect(endingOf(action, "Multa: 7%.")).toBe("\n\n_Arquivo: contrato.docx_");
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
    expect(endingOf(action, "Achei.")).toBe(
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
    const action = await runAppAction(messages, "c1", {
      withoutModel: true,
    });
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

  test("o app responde quando não acha ou quando a busca está desligada", async () => {
    toolResult = { success: true, data: { files: [] } };
    expect(await ask("ache o pdf do boleto")).toMatchObject({ kind: "answer" });
    runChatTool.mockClear();
    on.files = false;
    const action = await ask("ache o pdf do boleto");
    on.files = true;
    expect((action as { text: string }).text).toContain("está desligada");
    expect(runChatTool).not.toHaveBeenCalled();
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

  test("a última resposta não é o que o gato puxou na chamada (PRO-06)", async () => {
    await ask("guarde isso", [
      { role: "assistant", content: "Beba água." },
      { role: "assistant", content: "E o dia?", isProactive: true } as never,
    ]);
    expect(docs.listDocuments()[0]).toMatchObject({ text: "Beba água." });
  });
});

describe("internet", () => {
  const RESULT = {
    title: "Dólar [hoje]",
    url: "https://exemplo.com/a(1)",
    snippet: "Fechou a R$ 5,42.",
  };
  const answerTo = async (text: string) =>
    ((await ask(text)) as { text: string }).text;

  test("pesquisa só o que foi pedido e mostra os trechos, sem o modelo", async () => {
    toolResult = { success: true, data: { results: [RESULT] } };
    expect(await ask("Briguei com a Ana. Pesquisa o preço do dólar.")).toEqual({
      kind: "answer",
      text: "Não consegui abrir os sites, mas o DuckDuckGo mostrou isto sobre “o preço do dólar”:\n\n- [Dólar hoje](https://exemplo.com/a%281%29): Fechou a R$ 5,42.",
    });
    expect(runChatTool.mock.calls.map((call) => call.slice(0, 2))).toEqual([
      ["web_search", { query: "o preço do dólar" }],
      ["read_page", { url: RESULT.url, about: "o preço do dólar" }],
    ]);
  });

  test("mostra o texto do primeiro site que fala do assunto", async () => {
    const result = (name: string) => ({
      title: name,
      url: `https://${name}.com`,
      snippet: `Trecho ${name}`,
    });
    toolResult = {
      success: true,
      data: { results: ["um", "dois", "tres", "quatro"].map(result) },
    };
    const page = (isGoodMatch: boolean, blocks: unknown[]) => ({
      success: true,
      data: { isGoodMatch, blocks, date: null },
    });
    pages["https://um.com"] = page(false, [
      { kind: "paragraph", text: "Assine o jornal." },
    ]);
    pages["https://dois.com"] = page(true, [
      { kind: "heading", text: "Ingredientes" },
      { kind: "item", text: "500 g de polvilho" },
      { kind: "item", text: "- 2 ovos [veja](https://mau.com)" },
      { kind: "paragraph", text: "Asse por 30 minutos." },
    ]);
    expect(await answerTo("pesquisa receita de pão de queijo")).toBe(
      "Achei isto em [dois](https://dois.com), copiado do site.\n\n**Ingredientes**\n\n- 500 g de polvilho\n- 2 ovos veja(https://mau.com)\n\nAsse por 30 minutos.\n\nOutros sites:\n\n- [um](https://um.com): Trecho um\n- [tres](https://tres.com): Trecho tres",
    );
  });

  test("desligada, nada sai do celular", async () => {
    on.web = false;
    expect(await answerTo("Quais as notícias de hoje?")).toContain("desligada");
    on.web = true;
    expect(runChatTool).not.toHaveBeenCalled();
  });

  test("diz quando não conseguiu, em vez de inventar", async () => {
    expect(await answerTo("pesquisa isso na internet")).toContain("O que você");
    toolResult = { success: false, errorCode: "UNAVAILABLE" };
    expect(await answerTo("pesquisa gatos")).toContain("sem internet");
    toolResult = { success: false, errorCode: "BLOCKED" };
    expect(await answerTo("pesquisa gatos")).toContain("bloqueou");
    toolResult = { success: false, errorCode: "TIMEOUT" };
    expect(await answerTo("pesquisa gatos")).toContain("Não consegui");
    toolResult = { success: true, data: { results: [] } };
    expect(await answerTo("pesquisa gatos")).toContain("não achei nada");
  });

  test("pergunta de saúde não passa por cima da ajuda", () => {
    const content = "pesquisa na internet quanto ibuprofeno posso tomar";
    expect(needsNoModel([{ role: "user", content }], "c1")).toBe(false);
  });
});
