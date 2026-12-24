import type { Message } from "@/shared/ai/text-generation";

const user = (content: string): Message => ({ role: "user", content });
const assistant = (content: string): Message => ({
  role: "assistant",
  content,
});

/** Invented for the measurement: about 1,000 tokens for Qwen3. */
export const history: Message[] = [
  user(
    "Quero organizar uma horta pequena na varanda do apartamento. O sol bate só de manhã, das sete às onze. O que dá para plantar?",
  ),
  assistant(
    "Com quatro horas de sol pela manhã, as folhas e os temperos são a melhor escolha. Alface, rúcula, espinafre e agrião crescem bem e podem ser colhidos em cerca de quarenta dias. Entre os temperos, salsinha, cebolinha, coentro e hortelã aceitam meia-sombra. Manjericão e alecrim preferem mais sol, então coloque os dois no ponto mais claro da varanda. Evite tomate, pimentão e berinjela no começo, porque eles precisam de pelo menos seis horas de luz direta para dar frutos.",
  ),
  user(
    "Gostei da ideia dos temperos. Que tamanho de vaso devo comprar e que terra devo usar?",
  ),
  assistant(
    "Para salsinha, cebolinha e coentro, use uma jardineira de sessenta centímetros de comprimento e vinte de profundidade. A hortelã deve ficar sozinha em um vaso de cinco litros, porque as raízes dela se espalham e sufocam as outras plantas. Na terra, misture duas partes de terra vegetal, uma parte de composto orgânico e uma parte de areia grossa ou perlita. Essa mistura segura a umidade sem encharcar. No fundo, coloque uma camada fina de argila expandida e uma manta de drenagem, e confira se o vaso tem furos.",
  ),
  user(
    "Com que frequência eu rego? Viajo a trabalho e às vezes fico três dias fora de casa.",
  ),
  assistant(
    "No verão, regue todos os dias pela manhã. No inverno, dia sim, dia não costuma bastar. O melhor teste é colocar o dedo na terra: se os dois primeiros centímetros estiverem secos, é hora de regar. Para os dias de viagem, há três soluções simples. A primeira é um vaso autoirrigável, que tem um reservatório de água embaixo e dura até cinco dias. A segunda é uma garrafa com um furo pequeno na tampa, virada para baixo na terra. A terceira é um cordão de algodão ligando um balde de água ao vaso, que leva a umidade aos poucos. Antes de viajar, teste a solução por um fim de semana para ver se a água dura.",
  ),
  user(
    "E se aparecerem pulgões? Minha vizinha perdeu toda a couve por causa deles no ano passado.",
  ),
  assistant(
    "Os pulgões aparecem mais quando há adubo com muito nitrogênio ou quando as plantas ficam muito juntas. Olhe a parte de baixo das folhas uma vez por semana. Se encontrar poucos, tire com um jato de água ou com um pano úmido. Se forem muitos, misture uma colher de chá de sabão de coco neutro em um litro de água e borrife no fim da tarde, três vezes, com dois dias de intervalo. O óleo de neem também funciona, na dose indicada no rótulo. Plantar cebolinha e coentro perto das folhas ajuda, porque o cheiro atrapalha os insetos. Não use veneno comum, já que você vai comer as plantas.",
  ),
  user(
    "Quanto eu gastaria para começar com uma jardineira e dois vasos, sem exagerar?",
  ),
  assistant(
    "Uma jardineira de sessenta centímetros custa em torno de quarenta reais, e dois vasos de cinco litros saem por cerca de trinta reais. A terra vegetal, o composto e a perlita somam mais ou menos cinquenta reais e ainda sobra para repor depois. As mudas custam de três a seis reais cada uma, e as sementes são mais baratas, mas demoram mais. Com um regador pequeno, o total fica perto de cento e sessenta reais. Se quiser gastar menos, reaproveite baldes e potes grandes, fazendo furos no fundo, e comece só com cebolinha e hortelã.",
  ),
];

export const longQuestion = user(
  "Faça um resumo do plano em cinco passos, começando pelas compras deste fim de semana.",
);
export const nextQuestion = user(
  "Certo. E qual desses passos leva mais tempo para ficar pronto?",
);
export const afterReopening = user(
  "Voltei. O que eu devo fazer primeiro no sábado de manhã?",
);
export const shortQuestion = user("Oi! Me dê uma ideia de almoço rápido.");
export const searchQuestion = user(
  "Pesquise na web a previsão do tempo de amanhã em Recife.",
);
export const searchResult = {
  results: [
    {
      title: "Previsão inventada para o teste",
      snippet:
        "Recife terá sol entre nuvens, com máxima de 30 graus e mínima de 24 graus. A chance de chuva é de 20% no fim da tarde.",
    },
  ],
};

export const all: readonly Message[] = [
  ...history,
  longQuestion,
  nextQuestion,
  afterReopening,
  shortQuestion,
  searchQuestion,
];
