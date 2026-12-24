import { webQuery } from "@/features/chat/model/web-request";
import { expect, test } from "bun:test";

test.each([
  ["Pesquisa na internet sobre gatos pretos", "gatos pretos"],
  ["Busca na web o preço do dólar hoje", "o preço do dólar hoje"],
  ["Procura no Google o horário da farmácia", "o horário da farmácia"],
  ["Pesquise quanto custa um celular novo", "quanto custa um celular novo"],
  ["Pesquisa a história do café na internet, por favor", "a história do café"],
  ["Tive um dia ruim, pesquisa um filme leve", "um filme leve"],
  [
    "Sombra, você pode pesquisar pra mim quem foi Nise da Silveira? É pra escola.",
    "quem foi Nise da Silveira",
  ],
  ["Quais são as notícias de hoje?", "Quais são as notícias de hoje"],
  ["quanto está o dólar", "quanto está o dólar"],
  ["Vai chover amanhã em São Paulo?", "Vai chover amanhã em São Paulo"],
  ["Pesquisa isso na internet", ""],
  // The voice missed "pesquisa" on the phone.
  ["Na internet, uma receita de pão de queijo.", "receita de pão de queijo"],
  ["na internet o preço do arroz e do feijão", "o preço do arroz e do feijão"],
  ["Na internet, como fazer um bolo", "como fazer um bolo"],
])("pesquisa: %s", (text, query) => {
  expect(webQuery(text)).toBe(query);
});

test.each([
  "Vi uma coisa ruim na internet hoje",
  "Fui pesquisar na internet meus sintomas e fiquei com medo",
  "Minha pesquisa da faculdade está atrasada",
  "A pesquisa mostra que dormir é bom",
  "Trabalho no Google",
  "Na internet vi uma coisa ruim",
  "Na internet, um cara brigou com a Ana",
  "Na internet todo mundo parece feliz",
  "Na internet, uma receita de bolo me deixou triste",
  "Na internet o vídeo da Ana viralizou",
  "Na internet, fotos da minha filha",
  "Olha o que vi na internet",
  "Recebi notícias da minha mãe",
  "O que aconteceu hoje no trabalho foi horrível",
  "Quem ganhou meu coração?",
  "Você acha que vai chover na minha festa?",
  "Pesquisa nas minhas lembranças o nome da escola",
  "Tenho medo de comprar online",
  "Você acha que eu devo procurar outro emprego?",
  "Me conta uma história de um gato.",
])("não manda para fora: %s", (text) => {
  expect(webQuery(text)).toBeNull();
});
