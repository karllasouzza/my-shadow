import type { WebPage } from "@/shared/ai/tools";
import { readPageDefinition } from "@/shared/ai/tools/handlers/read-page";
import { readPage } from "@/shared/ai/tools/utils/page-text";
import { afterEach, expect, mock, test } from "bun:test";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function serve(body: string | Uint8Array, type = "text/html; charset=utf-8") {
  const fetchPage = mock(
    async (_url: string) =>
      new Response(body as string, { headers: { "content-type": type } }),
  );
  globalThis.fetch = fetchPage as unknown as typeof fetch;
  return fetchPage;
}

async function open(about: string, url = "https://exemplo.com/a") {
  const result = await readPageDefinition.handler({ url, about });
  return result.success ? (result.data as WebPage) : result.error.code;
}

const LONG =
  "O café chegou ao Brasil em 1727, trazido por Francisco de Melo Palheta, e as primeiras mudas foram plantadas no Pará.";
const ARTICLE = `<html><head><title>História do café</title><script>var a = "captcha";</script></head>
<body class="has-sidebar"><nav><ul><li>Início da navegação do site</li></ul></nav>
<div class="page"><article><h1>História do café</h1>
<p>${LONG}</p>
<div class="share-buttons"><p>Compartilhe este texto com quem gosta de café, agora mesmo.</p></div>
<h2>A chegada a São Paulo</h2>
<p>No século 19, as fazendas do Vale do Para&iacute;ba <strong>cresceram</strong>, com trabalho de <a href="/x">pessoas escravizadas</a>.</p>
<table><tr><th>Ano</th><th>Sacas</th></tr><tr><td>1850</td><td>2 milhões</td></tr></table>
<p><a href="/y">Veja também: dez cafeterias para conhecer em São Paulo ainda este ano</a></p>
</article></div>
<div id="comments"><p>Discordo de tudo, o melhor café é o do meu avô, sem dúvida nenhuma.</p></div>
<footer><p>Todos os direitos reservados ao site Exemplo, desde 1999, sempre.</p></footer></body></html>`;

test("tira o texto principal, sem menu, comentários nem links soltos", () => {
  expect(readPage(ARTICLE)).toMatchObject({
    title: "História do café",
    isRecipe: false,
    blocks: [
      { kind: "heading", text: "História do café" },
      { kind: "paragraph", text: LONG },
      { kind: "heading", text: "A chegada a São Paulo" },
      {
        kind: "paragraph",
        text: "No século 19, as fazendas do Vale do Paraíba cresceram, com trabalho de pessoas escravizadas.",
      },
      { kind: "item", text: "Ano | Sacas" },
      { kind: "item", text: "1850 | 2 milhões" },
    ],
  });
});

test("começa pela parte que fala do pedido", async () => {
  serve(ARTICLE);
  const page = (await open("fazendas do Vale do Paraíba")) as WebPage;
  expect(page.isGoodMatch).toBe(true);
  expect(page.blocks[0].text).toBe("A chegada a São Paulo");
});

test("uma receita vem inteira, com ingredientes e preparo", async () => {
  const recipe = {
    "@graph": [
      { "@type": "WebPage" },
      {
        "@type": ["Recipe"],
        recipeIngredient: ["500 g de polvilho azedo", "2 ovos"],
        recipeInstructions: [
          {
            "@type": "HowToSection",
            name: "Massa",
            itemListElement: [
              { "@type": "HowToStep", text: "Ferva o leite &amp; o óleo." },
              { "@type": "HowToStep", text: "<p>Junte o polvilho.</p>" },
            ],
          },
          "Asse por 30 minutos, até que os pães fiquem dourados por cima.",
        ],
      },
    ],
  };
  serve(
    `<script type="application/ld+json">${JSON.stringify(recipe)}</script><p>${LONG}</p>`,
  );
  const page = (await open("receita de pão de queijo")) as WebPage;
  expect(page.blocks.map(({ text }) => text)).toEqual([
    "Ingredientes",
    "500 g de polvilho azedo",
    "2 ovos",
    "Modo de preparo",
    "Massa",
    "Ferva o leite & o óleo.",
    "Junte o polvilho.",
    "Asse por 30 minutos, até que os pães fiquem dourados por cima.",
  ]);
});

test("na página inicial de um jornal, traz as manchetes", async () => {
  const titles = [1, 2, 3, 4, 5, 6].map(
    (n) => `Cidade ${n} inaugura uma biblioteca pública no centro`,
  );
  serve(
    titles.map((t) => `<div><a href="/n"><h2>${t}</h2></a></div>`).join(""),
  );
  const page = (await open("Quais são as notícias de hoje")) as WebPage;
  expect(page.blocks.map(({ text }) => text)).toEqual(titles);
});

test("dá preferência a páginas em português", async () => {
  serve(ARTICLE.replace("<html>", '<html lang="pt-BR">'));
  expect(await open("café")).toMatchObject({ isGoodMatch: true });
  serve(ARTICLE.replace("<html>", '<html lang="en">'));
  expect(await open("café")).toMatchObject({ isGoodMatch: false });
});

test("lê páginas antigas, em ISO-8859-1", async () => {
  const text = `<meta charset="iso-8859-1"><p>${LONG} Então a produção cresceu.</p>`;
  serve(
    Uint8Array.from(text, (c) => c.charCodeAt(0)),
    "text/html",
  );
  const page = (await open("café")) as WebPage;
  expect(page.blocks[0].text).toBe(`${LONG} Então a produção cresceu.`);
});

test("usa só endereços públicos e com criptografia", async () => {
  const fetchPage = serve(ARTICLE);
  await open("café", "http://exemplo.com/a");
  expect(fetchPage.mock.calls[0][0]).toBe("https://exemplo.com/a");
  expect(await open("café", "http://192.168.0.1/")).toBe("BLOCKED");
  expect(fetchPage).toHaveBeenCalledTimes(1);
});

test("diz que não leu o que não é texto", async () => {
  serve("%PDF-1.7", "application/pdf");
  expect(await open("café")).toBe("PARSE_ERROR");
  serve("<p>Ative o JavaScript para continuar.</p>");
  expect(await open("café")).toBe("PARSE_ERROR");
});
