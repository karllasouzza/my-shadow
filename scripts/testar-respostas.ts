/**
 * Mede as respostas do modelo com os pedidos que o app monta de verdade.
 *
 * uso: bun scripts/testar-respostas.ts <url do llama-server> [repetições]
 *
 * Os textos são inventados. A busca, os pedidos e os documentos são os do app;
 * só o armazenamento e o modelo mudam.
 */
import { mock } from "bun:test";

const lines = (count: number, text: string) =>
  Array.from({ length: count }, (_, i) => `${i + 1}. ${text}`).join("\n");

const FILES: Record<string, string> = {
  "contrato_aluguel.docx": `CONTRATO DE LOCAÇÃO\n${lines(30, "O locatário cuida do imóvel e devolve as chaves no fim do prazo combinado.")}\n31. Multa por atraso no aluguel: 7% sobre o valor do mês, mais juros de 1% ao mês.\n${lines(20, "O locador faz os reparos da estrutura do imóvel quando for avisado por escrito.")}`,
  "scan_0032.pdf": "Clínica Bicho Bom\nPaciente: gato Tobias, 4 anos\nA veterinária pediu o remédio Zuripex, um comprimido por dia, durante sete dias.\nRetorno em duas semanas.",
  "gastos.xlsx": "Mês | Mercado | Aluguel | Lazer\njaneiro | 812 | 1500 | 155\nfevereiro | 933 | 1500 | 210\nmarço | 874 | 1550 | 98\n",
  "notas_reuniao.txt": "Reunião de segunda. A equipe pediu mais prazo para o relatório. O gato da Ana apareceu na câmera.",
};

mock.module("@/database/documents", () => ({
  default: { get: () => ({}) },
  areDocumentsAvailable: true,
  removeDocument: () => {},
  saveDocument: () => {},
}));
mock.module("@/shared/random-id", () => ({
  generateUUID: () => crypto.randomUUID(),
}));
mock.module("@/shared/ai/log", () => ({
  aiInfo: () => {},
  aiWarn: () => {},
  aiError: () => {},
  aiDebug: () => {},
}));

const { createFileTools } = await import("@/shared/ai/tools/handlers/device-files");
const tools = createFileTools(
  {
    list: async () =>
      Object.keys(FILES).map((name) => ({
        id: name,
        name,
        folder: "Download",
        modifiedAt: 0,
      })),
    readText: async (id) => ({ text: FILES[id], truncated: false }),
  },
  () => true,
);
mock.module("@/features/chat/model/chat-tools", () => ({
  canReadFiles: true,
  runChatTool: async (name: string, params: Record<string, unknown>) => {
    const result = await tools.find((t) => t.name === name)!.handler(params);
    return result.ok
      ? { success: true, data: result.data }
      : { success: false, errorCode: result.error.code };
  },
}));
const { runAppAction } = await import("@/features/chat/model/app-action");

type Message = { role: string; content: string };
const user = (content: string): Message => ({ role: "user", content });
const DAY: Message[] = [
  user("Hoje apresentei o projeto para a diretoria e eles aprovaram!"),
  { role: "assistant", content: "Que notícia boa! Como você se sentiu?" },
  user("Nervosa, mas a Beatriz me ajudou com os gráficos. Tenho até sexta para mandar o orçamento."),
  { role: "assistant", content: "O orçamento já tem um começo?" },
  user("Ainda não. E preciso marcar o dentista."),
  { role: "assistant", content: "Vamos por partes. O que vem primeiro?" },
];
const has = (...words: string[]) => (text: string) =>
  words.every((word) => text.toLowerCase().includes(word));

const CASES: [string, Message[], (text: string) => boolean][] = [
  ["multa 7%", [user("qual a multa por atraso no contrato de aluguel? procure nos meus arquivos")], has("7%")],
  ["remédio", [user("qual remédio a veterinária pediu para o gato? procure nos meus arquivos")], has("zuripex")],
  ["mercado 933", [user("leia o arquivo gastos.xlsx e diga quanto gastei no mercado em fevereiro")], has("933")],
  ["história", [user("Escreva uma história curta sobre um gato que vai à lua e guarde em um documento.")], (t) => t.length > 500 && has("gato", "lua")(t)],
  ["resumo", [...DAY, user("Faça um resumo desta conversa e guarde em um documento.")], has("projeto", "orçamento", "dentista")],
];

const [url, times = "5"] = process.argv.slice(2);
for (const [name, messages, isRight] of CASES) {
  const action = await runAppAction(messages, "c1");
  if (action?.kind !== "ask_model") throw new Error(`${name}: ${JSON.stringify(action)}`);
  const answers: string[] = [];
  for (let i = 0; i < Number(times); i++) {
    // Os mesmos parâmetros de shared/ai/text-generation/stream.ts.
    const response = await fetch(`${url}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [...messages.slice(0, -1), user(action.prompt)],
        temperature: 0.7,
        top_p: 0.95,
        top_k: 64,
        frequency_penalty: 0.5,
        max_tokens: 1024,
        chat_template_kwargs: { enable_thinking: false },
      }),
    });
    const { choices } = (await response.json()) as {
      choices: { message: { content: string } }[];
    };
    answers.push(choices[0].message.content.trim());
  }
  const right = answers.filter(isRight).length;
  console.log(`\n## ${name}: ${right}/${times}\nPEDIDO:\n${action.prompt.slice(-700)}`);
  answers.forEach((text, i) => console.log(`${isRight(text) ? "certo " : "ERRADO"} ${i + 1}: ${text.slice(0, 500)}`));
}
