import { spellOut } from "@/features/voice/model/spoken-numbers";
import { describe, expect, it } from "bun:test";

const CASES: Record<string, string> = {
  // Times
  "Acorde às 7h30 amanhã.": "Acorde às sete e trinta amanhã.",
  "Leia às 20h.": "Leia às vinte horas.",
  "Volte à 1h.": "Volte à uma hora.",
  "Começa às 21:00.": "Começa às vinte e uma horas.",
  // Dates
  "É em 24/12/2026.":
    "É em vinte e quatro de dezembro de dois mil e vinte e seis.",
  "Dia 01/03 começa.": "Dia primeiro de março começa.",
  // Percentages
  "São 25% do total.": "São vinte e cinco por cento do total.",
  "Subiu 2,5%.": "Subiu dois vírgula cinco por cento.",
  // Money
  "Custa R$ 12,50 lá.": "Custa doze reais e cinquenta centavos lá.",
  "Só R$ 1.": "Só um real.",
  "Troco de R$ 0,05.": "Troco de cinco centavos.",
  "Foram R$ 1.200,00.": "Foram mil e duzentos reais.",
  "Vale R$ 20 mil.": "Vale vinte mil reais.",
  "Vale R$ 3 milhões.": "Vale três milhões de reais.",
  // Numbers
  "Zero é 0.": "Zero é zero.",
  "Foram 1.500 pessoas.": "Foram mil e quinhentas pessoas.",
  "Deu 9.999.": "Deu nove mil novecentos e noventa e nove.",
  "Deu 101 e 100.": "Deu cento e um e cem.",
  "Tenho 2 amigas e 1 gato.": "Tenho duas amigas e um gato.",
  "Faltam 2 dias e 2 problemas.": "Faltam dois dias e dois problemas.",
  "Deu 3,5 e 3.5.": "Deu três vírgula cinco e três vírgula cinco.",
  // Measures and short forms
  "Corra 5 km em 30 min.": "Corra cinco quilômetros em trinta minutos.",
  "Chegou em 1º, na 3ª vez.": "Chegou em primeiro, na terceira vez.",
  "A Dra. Ana usa IA.": "A doutora Ana usa inteligência artificial.",
  // Left as they are
  "Em 2 de 10.000 casos.": "Em dois de 10.000 casos.",
  "O modelo B12 é novo.": "O modelo B12 é novo.",
  "Sem números aqui.": "Sem números aqui.",
};

describe("spoken-numbers", () => {
  it("escreve por extenso o que a voz lê errado", () => {
    for (const [written, spoken] of Object.entries(CASES)) {
      expect(spellOut(written)).toBe(spoken);
    }
  });
});
