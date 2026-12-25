import { answerFromPage } from "@/shared/ai/tools/utils/page-answer";
import { expect, test } from "bun:test";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const read = (html: string, about: string) => answerFromPage(html, about, NOW);
const texts = (html: string, about: string) =>
  read(html, about)?.blocks.map(({ text }) => text);
const INTRO =
  "Fofinho, úmido e com muita cobertura, este bolo de cenoura faz sucesso em qualquer lanche, de domingo a domingo.";

test("a receita sem dados para buscadores também vem inteira", () => {
  const html = `<article><h1>Bolo de cenoura</h1><p>${INTRO}</p>
    <p><strong>Ingredientes:</strong></p><ul><li>3 cenouras</li><li>4 ovos</li></ul>
    <p><strong>Modo de preparo</strong></p><ol><li>Bata tudo.</li><li>Adicione os ovos.</li><li>4 ovos</li><li>Asse a 180 graus por 40 minutos.</li></ol>
    <h2>Leia também</h2><p>${INTRO} Outro texto.</p></article>`;
  expect(texts(html, "receita de bolo de cenoura")).toEqual([
    "Ingredientes:",
    "3 cenouras",
    "4 ovos",
    "Modo de preparo",
    "Bata tudo.",
    "Adicione os ovos.",
    "4 ovos",
    "Asse a 180 graus por 40 minutos.",
  ]);
});

test("a cotação aparece mesmo dentro de um link, e é exigida", () => {
  const text = `<p>${INTRO.replace("bolo de cenoura", "dólar")}</p>`;
  const html = `<div><a href="/d"><h2>Dólar fecha em queda, a R$ 5,64</h2></a></div><main>${text}</main>`;
  expect(texts(html, "quanto está o dólar")?.[0]).toBe(
    "Dólar fecha em queda, a R$ 5,64",
  );
  expect(read(html, "quanto está o dólar")?.isGoodMatch).toBe(true);
  expect(
    read(text + text.replace("Fofinho", "Caro"), "quanto está o dólar")
      ?.isGoodMatch,
  ).toBe(false);
});

test("o preço de um produto vem dos dados da loja", () => {
  const product = {
    "@type": "Product",
    name: "iPhone 16",
    offers: { priceCurrency: "BRL", lowPrice: 6999, highPrice: "8499.00" },
  };
  const html = `<script type="application/ld+json">${JSON.stringify(product)}</script><p>iPhone Duo, o mais novo.</p>`;
  expect(texts(html, "quanto custa um iphone 16")?.[0]).toBe(
    "iPhone 16: R$ 6.999,00 a R$ 8.499,00",
  );
});

test("um placar montado em pedaços fica em uma linha", () => {
  const html = `<a href="/j"><div>02/12</div><div>Flamengo</div><span>0</span><span>0</span><div>Chapecoense</div></a>`;
  expect(texts(html, "quem ganhou o último jogo do Flamengo")).toEqual([
    "02/12 Flamengo 0 0 Chapecoense",
  ]);
});

test("uma página velha não serve para o que muda sempre", () => {
  const html = `<meta property="article:published_time" content="2026-09-18T10:00:00Z"><meta property="og:type" content="article">
    <p>O Flamengo empatou ontem por 1 a 1 com o Independiente, no Maracanã, em um jogo de muitas chances perdidas pelos dois lados.</p>`;
  const page = read(html, "resultado do último jogo do Flamengo");
  expect(page?.date).toBe(Date.parse("2026-09-18T10:00:00Z"));
  expect(page?.isGoodMatch).toBe(false);
  expect(read(html, "Flamengo e Independiente")?.isGoodMatch).toBe(true);
});

test("lê a parte principal mesmo quando o nome dela parece propaganda", () => {
  const items = [1, 2, 3, 4, 5]
    .map(
      (n) => `<a href="/${n}">Prefeitura abre ${n} novas creches na cidade</a>`,
    )
    .join("");
  expect(
    texts(
      `<div class="bstn-fd-recommended">${items}</div>`,
      "notícias de hoje",
    ),
  ).toHaveLength(5);
});

test("um aviso escondido não vira previsão do tempo", () => {
  const html = `<div class="rain-alert-modal"><p>Chuva volumosa em São Paulo, acima de 50 mm</p></div>
    <p>Hoje, São Paulo tem 20% de chance de chuva</p><p>Amanhã, São Paulo tem 91% de chance de chuva</p>`;
  expect(texts(html, "vai chover amanhã em São Paulo")?.[0]).toBe(
    "Amanhã, São Paulo tem 91% de chance de chuva",
  );
});

test("instruções começam pelo passo a passo", () => {
  const html = `<article><h1>Como trocar a resistência do chuveiro</h1><p>${INTRO}</p>
    <h2>Trocar a resistência: passo a passo</h2><p>Desligue o disjuntor antes de tocar no chuveiro, e confira se a água não esquenta mais.</p></article>`;
  expect(texts(html, "como trocar a resistência do chuveiro")?.[0]).toBe(
    "Trocar a resistência: passo a passo",
  );
});

test("a linha de uma tabela vem com o cabeçalho, para saber o dia", () => {
  const html = `<table><thead><tr><th>Dado</th><th>Hoje</th><th>Amanhã</th></tr></thead>
    <tr><td>Vento</td><td>9 km/h</td><td>8 km/h</td></tr><tr><td>Chuva</td><td>25 mm</td><td>15 mm</td></tr></table>`;
  expect(texts(html, "vai chover amanhã em São Paulo")?.slice(0, 2)).toEqual([
    "Dado | Hoje | Amanhã",
    "Chuva | 25 mm | 15 mm",
  ]);
});

test("reconhece a data dos vários tipos de reportagem", () => {
  const data = { "@type": "ReportageNewsArticle", datePublished: "2022-05-27" };
  const html = `<script type="application/ld+json">${JSON.stringify(data)}</script><p>${INTRO} ${INTRO}</p>`;
  expect(read(html, "bolo de cenoura")?.date).toBe(Date.parse("2022-05-27"));
});
