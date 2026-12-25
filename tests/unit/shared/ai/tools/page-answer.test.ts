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
    <p><strong>Modo de preparo</strong></p><ol><li>Bata tudo.</li><li>Asse a 180 graus por 40 minutos.</li></ol>
    <h2>Leia também</h2><p>${INTRO} Outro texto.</p></article>`;
  expect(texts(html, "receita de bolo de cenoura")).toEqual([
    "Ingredientes:",
    "3 cenouras",
    "4 ovos",
    "Modo de preparo",
    "Bata tudo.",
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
  const html = `<meta property="article:published_time" content="2026-09-18T10:00:00Z">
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
