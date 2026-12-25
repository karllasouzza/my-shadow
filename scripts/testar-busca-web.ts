/**
 * Pesquisa de verdade e mostra o que sairia de cada site, sem o celular.
 *
 *   bun scripts/testar-busca-web.ts "receita de pão de queijo" "preço do dólar"
 *   bun scripts/testar-busca-web.ts --pagina salva.html "preço do dólar"
 */
import { readPageDefinition } from "@/shared/ai/tools/handlers/read-page";
import { webSearchDefinition } from "@/shared/ai/tools/handlers/web-search";
import { answerFromPage } from "@/shared/ai/tools/utils/page-answer";
import type { SearchResult, WebPage } from "@/shared/ai/tools/types";

const PAUSE_MS = 4_000;

function show({ blocks, date, isGoodMatch }: WebPage) {
  const when = date ? new Date(date).toLocaleDateString("pt-BR") : "sem data";
  console.log(`Serve para o pedido: ${isGoodMatch ? "sim" : "não"} (${when})`);
  for (const { kind, text } of blocks) console.log(`[${kind}] ${text}`);
}

const [option, file, about] = process.argv.slice(2);
if (option === "--pagina") {
  const page = answerFromPage(await Bun.file(file).text(), about);
  if (page) show(page);
  else console.log("Sem texto para ler.");
  process.exit();
}

for (const query of process.argv.slice(2)) {
  console.log(`\n\n# ${query}`);
  const search = await webSearchDefinition.handler({ query, count: 3 });
  if (!search.success) {
    console.log(`Sem resultado: ${search.error.code}`);
    continue;
  }
  for (const { url } of (search.data as { results: SearchResult[] }).results) {
    const startedAt = Date.now();
    const read = await readPageDefinition.handler({ url, about: query });
    console.log(`\n## ${url} (${Date.now() - startedAt} ms)`);
    if (!read.success) {
      console.log(`Não leu: ${read.error.code} ${read.error.message}`);
      continue;
    }
    show(read.data as WebPage);
  }
  // Sem pausa, o DuckDuckGo acha que é um robô.
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}
