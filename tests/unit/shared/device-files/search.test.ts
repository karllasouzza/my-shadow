import { describe, expect, it } from "bun:test";
import { splitPassages } from "@/shared/device-files/passages";
import { createFileSearch } from "@/shared/device-files/search";
import type { FileSource } from "@/shared/device-files/types";

interface FakeFile {
  name: string;
  text?: string | Error;
  folder?: string;
}

/** The first one is the most recent, like in the phone. */
function phone(files: FakeFile[]) {
  const reads: string[] = [];
  const source: FileSource = {
    list: async () =>
      files.map(({ name, folder = "Download" }, index) => ({
        id: name,
        name,
        folder,
        modifiedAt: 1_000_000 - index,
      })),
    readText: async (id, maxChars) => {
      reads.push(id);
      const text = files.find(({ name }) => name === id)?.text ?? "";
      if (text instanceof Error) throw text;
      return { text: text.slice(0, maxChars), truncated: text.length > maxChars };
    },
  };
  return { source, reads };
}

const names = (result: { matches: readonly { file: { name: string } }[] }) =>
  result.matches.map(({ file }) => file.name);

const filler = (count: number) =>
  Array.from({ length: count }, (_, i) => `Linha ${i} sobre jardinagem.`).join("\n");

describe("busca nos arquivos", () => {
  it("acha pelo nome, sem acento e com plural", async () => {
    const { source } = phone([
      { name: "ferias.pdf", text: "praia" },
      { name: "Contrato_Aluguel_2025.pdf", text: "cláusula" },
    ]);
    const result = await createFileSearch(source).search("contratos de aluguéis");
    expect(names(result)).toEqual(["Contrato_Aluguel_2025.pdf"]);
  });

  it("acha pelo conteúdo e devolve o trecho certo", async () => {
    const { source } = phone([
      { name: "receita.txt", text: "bolo de cenoura" },
      {
        name: "scan_0032.pdf",
        text: `${filler(80)}\nA multa por atraso é de 2%.\n${filler(80)}`,
      },
    ]);
    const { matches } = await createFileSearch(source).search("multa por atraso");
    expect(matches).toHaveLength(1);
    expect(matches[0].file.name).toBe("scan_0032.pdf");
    expect(matches[0].excerpt).toContain("multa por atraso é de 2%");
    expect(matches[0].excerpt.length).toBeLessThanOrEqual(400);
  });

  it("junta o que está no nome com o que está no texto", async () => {
    const { source } = phone([
      { name: "notas.txt", text: "vencimento do cartão" },
      { name: "contrato.pdf", text: "O vencimento é todo dia 5." },
    ]);
    const result = await createFileSearch(source).search("vencimento contrato");
    expect(names(result)).toEqual(["contrato.pdf"]);
  });

  it("usa o tipo pedido como filtro e lista os recentes sem assunto", async () => {
    const { source, reads } = phone([
      { name: "orcamento.pdf" },
      { name: "orcamento.xlsx" },
      { name: "gastos.csv" },
    ]);
    const search = createFileSearch(source);
    expect(names(await search.search("planilha de orçamento"))).toEqual([
      "orcamento.xlsx",
    ]);
    reads.length = 0;
    expect(names(await search.search("minhas planilhas"))).toEqual([
      "orcamento.xlsx",
      "gastos.csv",
    ]);
    expect(reads).toEqual([]);
  });

  it("não traz arquivos sem relação nem para por causa de um que não abre", async () => {
    const { source } = phone([
      { name: "quebrado.pdf", text: new Error("corrupted") },
      { name: "a.txt", text: "nada a ver" },
      { name: "b.txt", text: "consulta com a dermatologista" },
    ]);
    const search = createFileSearch(source);
    expect(names(await search.search("dermatologista"))).toEqual(["b.txt"]);
    // Half of the words is a coincidence.
    expect(names(await search.search("consulta astronomia"))).toEqual([]);
    const nothing = await search.search("astronomia");
    expect(nothing).toEqual({ matches: [], opened: 3, total: 3 });
  });

  it("abre primeiro os que têm o nome parecido e respeita o tempo", async () => {
    const files = Array.from({ length: 50 }, (_, i) => ({
      name: `nota${i}.txt`,
      text: "qualquer",
    }));
    const { source, reads } = phone([
      ...files,
      { name: "viagem.txt", text: "roteiro" },
    ]);
    let time = 0;
    const search = createFileSearch(source, () => (time += 1_000));
    const result = await search.search("viagem lisboa");
    expect(reads[0]).toBe("viagem.txt");
    expect(result.opened).toBeLessThan(10);
    expect(result.total).toBe(51);
  });

  it("não lê de novo um arquivo que não mudou", async () => {
    const { source, reads } = phone([{ name: "a.txt", text: "gato preto" }]);
    const search = createFileSearch(source);
    await search.search("gato");
    await search.search("preto");
    expect(reads).toEqual(["a.txt"]);
  });
});

describe("leitura de um arquivo", () => {
  const { source } = phone([
    { name: "Manual da Geladeira.pdf", text: `${filler(300)}\nPara degelo, aperte o botão azul.` },
    { name: "vazio.pdf", text: "" },
  ]);
  const { read } = createFileSearch(source);

  it("lê em partes que juntas têm o arquivo todo", async () => {
    const first = (await read("Manual da Geladeira.pdf"))!;
    expect(first.part).toBe(1);
    expect(first.text.length).toBeLessThanOrEqual(6 * 401);
    const texts = [first.text];
    for (let part = 2; part <= first.parts; part++) {
      texts.push((await read("Manual da Geladeira.pdf", { part }))!.text);
    }
    expect(texts.join("\n")).toBe(
      `${filler(300)}\nPara degelo, aperte o botão azul.`,
    );
  });

  it("abre a parte que fala do assunto", async () => {
    const result = (await read("Manual da Geladeira.pdf", { about: "degelo" }))!;
    expect(result.part).toBe(result.parts);
    expect(result.text).toContain("botão azul");
  });

  it("aceita o nome escrito de outro jeito e número de parte inválido", async () => {
    expect((await read("manual da geladeira"))?.file.name).toBe("Manual da Geladeira.pdf");
    expect((await read("manual geladeira.docx"))?.file.name).toBe("Manual da Geladeira.pdf");
    expect(await read("carro.pdf")).toBeNull();
    expect((await read("Manual da Geladeira.pdf", { part: NaN }))?.part).toBe(1);
    expect((await read("Manual da Geladeira.pdf", { part: 999 }))?.text).toContain("degelo");
    expect((await read("vazio.pdf"))?.text).toBe("");
  });
});

describe("splitPassages", () => {
  it("corta texto sem espaços sem perder nada", () => {
    const text = "x".repeat(1_000);
    const passages = splitPassages(text);
    expect(passages.map((p) => p.text).join("")).toBe(text);
    expect(splitPassages("  \n \n ")).toEqual([]);
  });
});
