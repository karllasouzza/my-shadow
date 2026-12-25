/**
 * Pesquisa de verdade e mostra o que sairia de cada site, sem o celular.
 *
 *   bun scripts/testar-busca-web.ts "receita de pão de queijo" "preço do dólar"
 */
import { readPageDefinition } from "@/shared/ai/tools/handlers/read-page";
import { webSearchDefinition } from "@/shared/ai/tools/handlers/web-search";
import type { SearchResult, WebPage } from "@/shared/ai/tools/types";

const PAUSE_MS = 4_000;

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
    const { blocks, isGoodMatch } = read.data as WebPage;
    console.log(`Serve para o pedido: ${isGoodMatch ? "sim" : "não"}`);
    for (const { kind, text } of blocks) console.log(`[${kind}] ${text}`);
  }
  // Sem pausa, o DuckDuckGo acha que é um robô.
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}
