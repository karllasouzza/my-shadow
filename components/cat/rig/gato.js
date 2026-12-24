// Estados, poses e animacao do gato. Nao importa nada: recebe as cenas ja carregadas do three.js.
// Osso: [x, y, z] em radianos (x inclina, y vira, z tomba); zerado = sentado. _E e _D = esquerda e direita de quem olha.
// Movimento: { dura, ossos, rosto, objetos }, cada trilha com quadros-chave [segundo, valores..., ritmo?].
//   ritmo ate o quadro: nada = suave, 'r' = sai rapido e freia, 'a' = acelera, 'l' = linear. Ossos e rosto SOMAM a pose.
//   objetos: [segundo, x, y, z, rx, ry, rz, escala]. desloca: [segundo, x, y, z] leva o gato inteiro. preso: { objeto: [osso, x, y, z, rx, ry, rz] }.
// Tempos medidos em videos de gatos reais (lista no README) e exagerados para desenho.

const R = 0.29; // raio do novelo
const bola = (t, x, y = R, ritmo) => [t, x, y, 1.12, 0, 0, -x / R, 1, ritmo];
const junto = (a, b) => ({ [a + '_E']: b, [a + '_D']: b });
const parado = { dura: 3.4 }, NADA = { dura: 1 };

// Abre devagar, a cabeca sobe por ultimo, segura no auge e fecha de uma vez.
const boceja = {
  dura: 3,
  ossos: {
    cabeca: [[0, 0, 0, 0], [0.35, 0.12, 0, 0], [0.75, 0, 0, 0.03], [1.2, -0.46, 0, 0.09], [1.6, -0.5, 0, 0.1], [1.78, -0.05, 0, 0.02, 'r'], [2, 0.09, 0, 0], [2.4, 0, -0.24, 0.05], [2.7, 0, -0.2, 0.05], [3, 0, 0, 0]],
    pescoco: [[0, 0, 0, 0], [0.7, 0.03, 0, 0], [1.25, -0.16, 0, 0], [1.6, -0.17, 0, 0], [1.85, 0.03, 0, 0, 'r'], [2.2, 0, 0, 0]],
    peito: [[0, 0, 0, 0], [1.25, -0.1, 0, 0], [1.6, -0.1, 0, 0], [1.95, 0.05, 0, 0], [2.5, 0, 0, 0]],
    orelha_E: [[0.4, 0, 0, 0], [1.2, -0.4, -0.3, 0.38], [1.6, -0.4, -0.3, 0.38], [1.8, 0, 0, 0, 'r']],
    orelha_D: [[0.4, 0, 0, 0], [1.2, -0.4, 0.3, -0.38], [1.6, -0.4, 0.3, -0.38], [1.8, 0, 0, 0, 'r']],
  },
  rosto: {
    ...junto('piscar', [[0, 0], [0.3, 0.55], [0.8, 0.85], [1.1, 1], [1.65, 1], [1.9, 0]]),
    boca_aberta: [[0.15, 0], [0.4, 0.22], [0.75, 0.42], [1.15, 1], [1.58, 1], [1.72, 0, 'r']],
    lingua: [[1.78, 0], [1.92, 1], [2.08, 1], [2.22, 0]],
  },
};

// A pata fica quase parada no peito; quem trabalha e a cabeca, uma lambida a cada 0,45 s. Depois a pata esfrega o rosto.
const lambidas = [0.7, 1.15, 1.6, 2.05, 3.95, 4.4], esfrega = [2.65, 3.25];
const lambe = {
  dura: 5.6,
  ossos: {
    peito: [[0, 0, 0, 0], [0.6, 0.12, 0.04, 0.03], [4.9, 0.12, 0.04, 0.03], [5.4, 0, 0, 0]],
    braco_D: [[0, 0, 0, 0], [0.55, -1.02, 0, -0.22], [2.4, -1.02, 0, -0.22], ...esfrega.flatMap((t) => [[t, -1.62, 0, 0.12], [t + 0.28, -1.18, 0, -0.2]]), [3.85, -1.02, 0, -0.22], [4.9, -1.02, 0, -0.22], [5.35, 0, 0, 0]],
    antebraco_D: [[0, 0, 0, 0], [0.55, -1.1, 0, 0], [2.4, -1.1, 0, 0], [2.65, -1.25, 0, 0], [3.5, -1.25, 0, 0], [3.85, -1.1, 0, 0], [4.9, -1.1, 0, 0], [5.3, 0, 0, 0]],
    pata_D: [[0, 0, 0, 0], [0.55, 0.7, 0, 0], [4.9, 0.7, 0, 0], [5.3, 0, 0, 0]],
    cabeca: [[0, 0, 0, 0], [0.55, 0.3, 0.12, 0.08], ...lambidas.slice(0, 4).flatMap((t) => [[t + 0.14, 0.4, 0.1, 0.05], [t + 0.32, 0.16, 0.16, 0.12]]),
      ...esfrega.flatMap((t) => [[t - 0.1, 0.22, 0.05, -0.1], [t + 0.24, 0.5, 0.2, 0.34]]), [3.8, 0.3, 0.12, 0.08], ...lambidas.slice(4).flatMap((t) => [[t + 0.14, 0.4, 0.1, 0.05], [t + 0.32, 0.16, 0.16, 0.12]]), [5.4, 0, 0, 0]],
    orelha_D: [[2.5, 0, 0, 0], ...esfrega.flatMap((t) => [[t + 0.1, -0.3, 0, -0.5], [t + 0.3, 0, 0, 0, 'r']])],
  },
  rosto: {
    ...junto('piscar', [[0.2, 0], [0.6, 0.62], [2.4, 0.62], [2.6, 1], [3.6, 1], [3.8, 0.62], [4.9, 0.62], [5.2, 0]]),
    lingua: lambidas.flatMap((t) => [[t, 0], [t + 0.12, 1], [t + 0.28, 1], [t + 0.38, 0]]),
  },
};

// Encara o novelo imovel, rebola, da o bote em 0,1 s; a bola freia sozinha, a cabeca segue atrasada e a outra pata prende.
const brinca = {
  dura: 4.6, foco: true, // foco: nao pisca sozinho no meio da acao
  objetos: {
    novelo: [bola(0, 0.56), bola(1.02, 0.56), bola(1.3, 0.1, 0.46, 'r'), bola(1.55, -0.3), bola(1.9, -0.56, R, 'r'), bola(2.72, -0.56), bola(3, -0.1, 0.46, 'r'), bola(3.25, 0.3), bola(3.6, 0.56, R, 'r')],
    fio: [[0, 0.56, 0, 1.1, 0, 0, 0, 1], [1.02, 0.56, 0, 1.1, 0, 0, 0, 1], [1.9, -0.56, 0, 1.1, 0, 0, 0, 1, 'r'], [2.72, -0.56, 0, 1.1, 0, 0, 0, 1], [3.6, 0.56, 0, 1.1, 0, 0, 0, 1, 'r']],
    riscos: [[1, 0.62, 0.38, 1.25, 0, 0, 0, 0], [1.08, 0.62, 0.38, 1.25, 0, 0, 0, 1.2, 'r'], [1.3, 0.7, 0.38, 1.25, 0, 0, 0, 0], [1.31, -0.62, 0.38, 1.25, 0, Math.PI, 0, 0], [2.7, -0.62, 0.38, 1.25, 0, Math.PI, 0, 0], [2.78, -0.62, 0.38, 1.25, 0, Math.PI, 0, 1.2, 'r'], [3, -0.7, 0.38, 1.25, 0, Math.PI, 0, 0]],
  },
  ossos: {
    quadril: [[0.25, 0, 0, 0], [0.36, 0, 0, 0.06], [0.48, 0, 0, -0.06], [0.6, 0, 0, 0.06], [0.72, 0, 0, -0.06], [0.86, 0, 0, 0]],
    peito: [[0, 0.02, 0.16, 0], [0.8, 0.08, 0.16, 0], [1.05, -0.04, -0.06, 0, 'r'], [1.9, 0.06, -0.16, 0], [2.45, 0.08, -0.16, 0], [2.75, -0.04, 0.06, 0, 'r'], [3.6, 0.06, 0.16, 0], [4.6, 0.02, 0.16, 0]],
    cabeca: [[0, 0, 0.32, -0.08], [0.8, 0.1, 0.32, -0.1], [1.05, 0.02, 0.3, 0], [1.42, 0, -0.1, 0.06], [2, 0.06, -0.36, 0.12, 'r'], [2.5, 0.1, -0.34, 0.1], [2.76, 0.02, -0.3, 0], [3.12, 0, 0.1, -0.06], [3.7, 0.06, 0.36, -0.14, 'r'], [4.6, 0, 0.32, -0.08]],
    braco_D: [[0.74, 0, 0, 0], [0.92, -0.62, 0, 0.34], [1.03, -0.74, 0, -0.5, 'a'], [1.25, -0.5, 0, -0.42], [1.55, 0, 0, 0], [3.3, 0, 0, 0], [3.52, -0.72, 0, 0.12], [3.66, -0.58, 0, 0.22, 'a'], [4.2, -0.56, 0, 0.22], [4.55, 0, 0, 0]],
    antebraco_D: [[0.74, 0, 0, 0], [0.92, -0.75, 0, 0], [1.03, -0.2, 0, 0, 'a'], [1.55, 0, 0, 0], [3.3, 0, 0, 0], [3.52, -0.4, 0, 0], [3.66, -0.15, 0, 0], [4.2, -0.15, 0, 0], [4.55, 0, 0, 0]],
    braco_E: [[1.6, 0, 0, 0], [1.82, -0.72, 0, -0.12], [1.96, -0.58, 0, -0.22, 'a'], [2.4, -0.56, 0, -0.22], [2.62, -0.66, 0, -0.36], [2.73, -0.74, 0, 0.5, 'a'], [2.95, -0.5, 0, 0.42], [3.25, 0, 0, 0]],
    antebraco_E: [[1.6, 0, 0, 0], [1.82, -0.4, 0, 0], [1.96, -0.15, 0, 0], [2.4, -0.15, 0, 0], [2.62, -0.75, 0, 0], [2.73, -0.2, 0, 0, 'a'], [3.25, 0, 0, 0]],
  },
  rosto: { // o olho chega antes da cabeca
    olhar_D: [[0, 0.8], [1.02, 0.8], [1.2, 0], [2.9, 0], [3.2, 0.8]], olhar_E: [[1.05, 0], [1.3, 0.8], [2.74, 0.8], [2.9, 0]],
    pupila_aberta: [[0, 0.5], [0.7, 1], [1.05, 1], [1.5, 0.6], [2.4, 1], [3.4, 0.6], [4.6, 0.5]],
  },
};
const VOLTAS = ['volta1', 'volta2', 'volta3', 'volta4'];
const roda = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 4 + 0.46; return [a, Math.sin(a) * 1.25, Math.cos(a) * 1.12]; });
const enrola = { // a bola da duas voltas no gato e a cabeca tenta acompanhar
  dura: 1.8,
  objetos: {
    novelo: roda.map(([a, x, z], i) => [i * 0.15, x, R + 0.1 + i * 0.07, z, a, 0, -a * 3, 1, 'l']),
    ...Object.fromEntries(VOLTAS.map((n, i) => [n, [[0.35 + i * 0.4, 0, 0, 0, 0, 0, 0, 0], [0.55 + i * 0.4, 0, 0, 0, 0, 0, 0, 1.1], [0.65 + i * 0.4, 0, 0, 0, 0, 0, 0, 1]]])),
  },
  ossos: { cabeca: [[0, 0, 0.32, 0], [0.3, 0, 0.7, 0.1], [0.65, 0, -0.7, -0.1], [1, 0, 0.6, 0.12], [1.35, 0, -0.5, -0.12], [1.8, -0.1, 0, 0]], orelha_E: [[1.2, 0, 0, 0], [1.8, -0.1, 0.3, 0.5]], orelha_D: [[1.2, 0, 0, 0], [1.8, -0.1, -0.3, -0.5]], peito: [[0, 0, 0, 0], [0.4, 0, 0.12, 0.05], [0.8, 0, -0.12, -0.05], [1.2, 0, 0.1, 0.05], [1.8, 0, 0, 0]] },
  rosto: { pupila_aberta: [[0, 0.5], [0.4, 1], [1.8, 0.3]], ...junto('piscar', [[1.4, 0], [1.8, 0.4]]) },
};
const enrolado = { // desistiu: olha para a pessoa, suspira, e a bola fica na cabeca
  dura: 4,
  objetos: { ...Object.fromEntries(VOLTAS.map((n) => [n, [[0, 0, 0, 0, 0, 0, 0, 1]]])) }, preso: { novelo: ['cabeca', 0, 1, 0.05, 0.3, 0, 0] },
  ossos: { orelha_E: [[0, -0.1, 0.3, 0.5]], orelha_D: [[0, -0.1, -0.3, -0.5]], cabeca: [[0, -0.1, 0, 0]], peito: [[1.2, 0, 0, 0], [1.9, -0.07, 0, 0], [2.7, 0.04, 0, 0], [3.4, 0, 0, 0]] },
  rosto: { pupila_aberta: [[0, 0.3]], ...junto('piscar', [[0, 0.4], [1.9, 0.4], [2.1, 1], [2.5, 1], [2.8, 0.4]]), olhar_E: [[2.9, 0], [3.1, 0.8], [3.7, 0.8], [3.9, 0]] },
};

// Olha o cartao, olha para voce, espera... e empurra sem tirar o olho.
const carta = (t, x, y = 0.02, rz = 0, s = 1, ritmo) => [t, x, y, 1.02, 0.12, -0.15, rz, s, ritmo];
const empurra = {
  dura: 6, foco: true,
  objetos: {
    cartao: [carta(0, 0.46, 0.02, 0, 0), carta(0.2, 0.46, 0.02, 0, 1.12), carta(0.3, 0.46), carta(1.75, 0.46), carta(1.9, 0.6, 0.02, 0, 1, 'r'), carta(2.7, 0.6), carta(2.85, 0.76, 0.02, 0, 1, 'r'), carta(4, 0.76), carta(4.12, 0.98, 0.02, -0.25, 1, 'r'), carta(4.3, 1.08, -0.15, -0.9, 1, 'a'), carta(4.7, 1.3, -2.6, -3.4, 1, 'a'), carta(4.71, 1.3, -2.6, 0, 0)],
    estrela: [[5, 0.82, 2.72, 0.6, 0, 0, 0, 0], [5.15, 0.82, 2.72, 0.6, 0, 0, 0.5, 1.4], [5.5, 0.82, 2.72, 0.6, 0, 0, 1.3, 0]],
  },
  ossos: {
    peito: [[0, 0.04, 0.05, 0], [1.4, 0.1, 0.1, -0.02], [4, 0.12, 0.14, -0.05], [4.15, 0.14, 0.2, -0.08, 'r'], [4.9, 0.02, 0, 0]],
    cabeca: [[0, 0.24, 0.16, -0.04], [0.75, 0.24, 0.16, -0.04], [0.98, -0.04, -0.06, -0.12], [2.7, -0.05, -0.08, -0.14], [3.1, -0.05, -0.08, -0.22], [4.15, -0.06, -0.1, -0.24], [4.4, 0.34, 0.3, 0], [4.75, 0.38, 0.32, 0], [5, -0.08, 0, 0.14], [5.8, -0.08, 0, 0.14], [6, 0.05, 0.05, 0]],
    braco_D: [[1.05, 0, 0, 0], [1.5, -0.62, 0, 0.02], [1.75, -0.5, 0, 0.06], [1.9, -0.52, 0, 0.2, 'r'], [2.7, -0.5, 0, 0.18], [2.85, -0.52, 0, 0.34, 'r'], [3.6, -0.5, 0, 0.32], [3.95, -0.6, 0, 0.26], [4.1, -0.56, 0, 0.62, 'r'], [4.35, -0.5, 0, 0.55], [4.75, 0, 0, 0]],
    antebraco_D: [[1.05, 0, 0, 0], [1.4, -0.5, 0, 0], [1.75, -0.1, 0, 0], [4.1, -0.1, 0, 0], [4.75, 0, 0, 0]],
    pata_D: [[1.05, 0, 0, 0], [1.6, 0.4, 0, 0], [4.35, 0.4, 0, 0], [4.7, 0, 0, 0]],
  },
  rosto: {
    olhar_D: [[0, 0.7], [0.72, 0.7], [0.85, 0], [4.12, 0], [4.25, 1], [4.7, 1], [4.85, 0]], olhar_baixo: [[0, 1], [0.72, 1], [0.85, 0], [4.12, 0], [4.25, 1], [4.7, 1], [4.85, 0]],
    ...junto('piscar', [[0.8, 0], [1.1, 0.3], [4, 0.36], [4.2, 0], [5.05, 0], [5.3, 1], [5.5, 1], [5.75, 0]]),
  },
};

// A orelha vira de uma vez e trava; a cabeca tomba depois, passa um pouco do ponto e assenta.
const escuta = {
  dura: 5,
  ossos: {
    orelha_E: [[0, 0.1, 0, 0], [0.4, 0.1, 0, 0], [0.5, 0.15, -0.95, 0.08], [1.5, 0.15, -0.95, 0.08], [1.62, 0.12, 0.5, 0], [2.9, 0.12, 0.5, 0], [3, 0.1, -0.5, 0.05], [3.12, 0.12, 0.5, 0], [4.3, 0.12, 0.5, 0], [4.45, 0.1, 0, 0]],
    orelha_D: [[0, 0.1, 0, 0], [1.1, 0.1, 0, 0], [1.22, 0.15, 0.95, -0.08], [1.9, 0.15, 0.95, -0.08], [2.02, 0.12, -0.5, 0], [3.5, 0.12, -0.5, 0], [3.6, 0.1, 0.5, -0.05], [3.72, 0.12, -0.5, 0], [4.3, 0.12, -0.5, 0], [4.45, 0.1, 0, 0]],
    cabeca: [[0, 0, 0, 0], [0.62, 0, 0, 0], [0.92, 0.03, -0.08, 0.36], [1.1, 0, -0.06, 0.29], [2.3, 0, -0.06, 0.29], [2.68, 0.03, 0.08, -0.38], [2.88, 0, 0.06, -0.3], [4.2, 0, 0.06, -0.3], [4.6, 0, 0, 0.03], [4.8, 0, 0, 0]],
    pescoco: [[0, 0, 0, 0], [0.62, 0, 0, 0], [0.95, 0.06, 0, 0.08], [2.3, 0.06, 0, 0.08], [2.7, 0.06, 0, -0.08], [4.2, 0.06, 0, -0.08], [4.6, 0, 0, 0]],
    peito: [[0, 0, 0, 0], [0.95, 0.07, 0, 0.02], [2.3, 0.07, 0, 0.02], [2.7, 0.07, 0, -0.02], [4.2, 0.07, 0, -0.02], [4.7, 0, 0, 0]],
  },
  rosto: { ...junto('piscar', [[2.35, 0], [2.45, 1], [2.52, 1], [2.64, 0]]), pupila_aberta: [[0, 0], [0.7, 0.35], [2.4, 0], [2.7, 0.35], [4.6, 0]] },
};

const Z = [0, 1, 2].map((i) => ['z' + (i + 1), i]);
const ronca = { // respiro lento e fundo; uma orelha treme uma vez, em um decimo de segundo
  dura: 4.2,
  objetos: { caixa: [[0, 0, 0, 0.12, 0, 0, 0, 1]], ...Object.fromEntries(Z.map(([n, i]) => [n, [[i * 0.8, -0.95, 1.7, 1, 0, 0, -0.2, 0], [i * 0.8 + 0.7, -1.15, 2.05, 1, 0, 0, 0.2, 1], [i * 0.8 + 1.6, -1.0, 2.5, 1, 0, 0, -0.15, 1.1], [i * 0.8 + 2.4, -1.3, 2.9, 1, 0, 0, 0.2, 0]]])) },
  ossos: { cabeca: [[0, 0, 0, 0], [1.7, -0.06, 0, 0.02], [4.2, 0, 0, 0]], orelha_D: [[2.9, 0, 0, 0], [2.98, 0.1, 0.7, 0.2], [3.08, 0, 0, 0], [3.16, 0.05, 0.4, 0.1], [3.28, 0, 0, 0]] },
  escala: { coluna: [[0, 1], [1.7, 1.1], [2, 1.1], [4.2, 1]] },
};

// So o focinho na borda (corpo encolhido, cabeca inteira) ou so o rabo de fora: cabe tudo dentro da caixa.
const CX = [0, 0, 0.45], E = 0.15;
const caixa = (...q) => q.map(([t, x = 0, rz = 0, s = 1, r]) => [t, x, CX[1], CX[2], 0, 0, rz, s, r]);
const pula = { // agacha, salta e mergulha de cabeca
  dura: 1.6, foco: true,
  objetos: { caixa: caixa([0, 0, 0, 0], [0.22, 0, 0, 1.08, 'r'], [0.34], [1.2], [1.36, 0, 0.07], [1.44, 0, -0.05], [1.55]) },
  desloca: [[0, 0, 0, 0], [0.3, 0, 0, -0.75, 'r'], [0.55, 0, -0.02, -0.75], [0.85, 0, 0.85, -0.2, 'r'], [1.05, 0, 1.75, -0.8], [1.2, 0, 1.55, 0, 'l'], [1.34, 0, 0.3, 0.45, 'a']],
  ossos: { raiz: [[0.55, 0, 0, 0], [0.8, 0.25, 0, 0], [1.05, 1.5, 0, 0], [1.24, 2.75, 0, 0, 'l']], coluna: [[0.3, 0, 0, 0], [0.52, 0.28, 0, 0], [0.8, -0.1, 0, 0]], peito: [[0.3, 0, 0, 0], [0.52, 0.22, 0, 0], [0.8, -0.1, 0, 0]], cabeca: [[0, 0.1, 0, 0], [0.3, 0.3, 0, 0], [0.52, -0.2, 0, 0], [0.9, 0, 0, 0]], ...junto('braco', [[0.55, 0, 0, 0], [0.85, -1.3, 0, 0]]) },
  escala: { raiz: [[0.6, 1], [0.85, 0.82], [1.05, 0.7], [1.22, 0.5, 'l'], [1.34, 0.12, 'a']] }, rosto: { pupila_aberta: [[0, 0], [0.4, 1]] },
};
const fuca = { // rabo de fora abanando enquanto revira a caixa; depois espia pela borda
  dura: 6.4,
  objetos: {
    caixa: caixa([0], ...[0.3, 0.75, 1.25, 1.7, 2.2].flatMap((t, i) => [[t, 0], [t + 0.08, i % 2 ? -0.05 : 0.05, i % 2 ? 0.05 : -0.05], [t + 0.2, 0]]), [2.75, 0, 0], [2.85, 0, 0.03], [3, 0]),
    cartao: [[0.7, -0.3, 0.6, 0.4, 1.3, 0, 0, 0], [0.85, -0.45, 1.3, 0.5, 1.3, 0.5, 0, 1, 'r'], [1.3, -1, 2.3, 0.7, 1.3, 1.8, 0, 1, 'r'], [2, -1.7, 0.3, 0.9, 1.3, 4.2, 0, 1, 'a'], [2.05, -1.7, 0.3, 0.9, 1.3, 4.2, 0, 0]],
  },
  desloca: [[0, 0, 0.2, 0.45], [2.6, 0, 0.2, 0.45], [2.62, 0, -0.32, 0.45], [2.9, 0, -0.08, 0.5, 'r'], [3.05, 0, -0.17, 0.5], [6, 0, -0.17, 0.5], [6.25, 0, -0.32, 0.45, 'a'], [6.27, 0, 0.2, 0.45]],
  ossos: {
    rabo_1: [[0, 0, 0, 0.75], ...[0.3, 0.65, 1, 1.35, 1.7, 2.05].map((t, i) => [t, 0, 0, i % 2 ? 0.95 : 0.55]), [2.5, 0, 0, 0.75]], rabo_4: [[0, 0, 0, -0.5]], rabo_5: [[0, 0, 0, -0.4]], rabo_7: [[0, 0, 0, -0.6]],
    cabeca: [[2.7, 0, 0, 0], [3.3, 0, 0, 0], [3.55, 0, -0.42, 0.05], [4.1, 0, -0.42, 0.05], [4.4, 0, 0.42, -0.05], [4.95, 0, 0.42, -0.05], [5.2, -0.05, 0, 0.1], [6, -0.05, 0, 0.1], [6.2, 0, 0, 0]],
    orelha_E: [[3.2, 0, 0, 0], [3.3, 0, -0.6, 0], [4.1, 0, -0.6, 0], [4.2, 0, 0.3, 0], [5.1, 0, 0, 0]], orelha_D: [[4.1, 0, 0, 0], [4.2, 0, 0.6, 0], [4.9, 0, 0.6, 0], [5, 0, 0, 0]],
  },
  escala: { raiz: [[0, 0.12], [2.6, 0.12], [2.61, 1], [6.25, 1], [6.26, 0.12]], rabo_1: [[0, 0.1], [0.2, 9, 'r'], [2.35, 9], [2.58, 0.1, 'a']], quadril: [[2.6, 1], [2.61, E], [6.25, E], [6.26, 1]], cabeca: [[2.6, 0.5], [2.78, 1 / E, 'r'], [6.05, 1 / E], [6.24, 0.5, 'a'], [6.26, 1]] },
  rosto: { pupila_aberta: [[2.6, 0.9], [6, 0.9]], olhar_E: [[3.2, 0], [3.35, 0.8], [4.1, 0.8], [4.25, 0]], olhar_D: [[4.1, 0], [4.25, 0.8], [4.95, 0.8], [5.1, 0]] },
};

// Amassa pao: uma pata de cada vez, perto de 0,9 s cada, corpo balancando para o lado que aperta. gato.progresso (0 a 1) enche a almofada.
const fofo = {
  dura: 1.8, foco: true, objetos: { almofada: [[0, 0, 0, 0.98, 0, 0, 0, 1]] },
  ossos: {
    quadril: [[0, 0, 0, 0.03], [0.45, 0, 0, -0.05], [0.9, 0, 0, -0.03], [1.35, 0, 0, 0.05], [1.8, 0, 0, 0.03]],
    peito: [[0, 0.06, 0, 0], [0.4, 0.13, 0, 0.05], [0.9, 0.06, 0, 0], [1.3, 0.13, 0, -0.05], [1.8, 0.06, 0, 0]],
    cabeca: [[0, 0.02, 0, -0.03], [0.45, 0.08, 0, 0.06], [0.9, 0.02, 0, 0.03], [1.35, 0.08, 0, -0.06], [1.8, 0.02, 0, -0.03]],
    braco_D: [[0, -0.95, 0, 0], [0.4, -0.5, 0, 0], [0.8, -0.5, 0, 0], [1.3, -0.75, 0, 0], [1.8, -0.95, 0, 0]], antebraco_D: [[0, -0.6, 0, 0], [0.4, -0.05, 0, 0], [0.8, -0.05, 0, 0], [1.3, -0.5, 0, 0], [1.8, -0.6, 0, 0]], pata_D: [[0, 0.9, 0, 0], [0.4, 0.45, 0, 0], [0.8, 0.45, 0, 0], [1.3, 0.8, 0, 0], [1.8, 0.9, 0, 0]],
    braco_E: [[0, -0.5, 0, 0], [0.4, -0.75, 0, 0], [0.9, -0.95, 0, 0], [1.3, -0.5, 0, 0], [1.8, -0.5, 0, 0]], antebraco_E: [[0, -0.05, 0, 0], [0.4, -0.5, 0, 0], [0.9, -0.6, 0, 0], [1.3, -0.05, 0, 0], [1.8, -0.05, 0, 0]], pata_E: [[0, 0.45, 0, 0], [0.4, 0.8, 0, 0], [0.9, 0.9, 0, 0], [1.3, 0.45, 0, 0], [1.8, 0.45, 0, 0]],
  },
  extra({ t, objetos, progresso }) { // cada apertao afunda a almofada, que volta fofa
    const o = objetos.almofada, s = 0.75 + 0.55 * progresso, a = Math.sin((t / 0.9) * Math.PI) ** 2; if (o) { o.scale.set(s * (1 + 0.05 * a), s * (1.25 - 0.22 * a), s); o.rotation.z = Math.sin((t / 1.8) * Math.PI * 2) * 0.05; }
  },
};

// Puxa o rabo para a frente, amarra o fio na ponta e mostra.
const LACO = ['rabo_7', 0.02, 0.06, 0.2, 0, 0, -0.1];
const amarra = {
  dura: 4, foco: true, preso: { laco: LACO },
  objetos: { novelo: [[0, 0.1, R, 1.25, 0, 0, 0, 0], [0.25, 0.1, R, 1.25, 0, 0, 0, 1.1], [0.35, 0.1, R, 1.25, 0, 0, 0, 1], [1.1, 0.1, R, 1.25, 0, 0, 0, 1], [2.4, -0.35, R, 1.25, 0, 0, 1.6, 1]], fio: [[0.3, 0.1, 0, 1.2, 0, 0.1, 0, 0], [0.5, 0.1, 0, 1.2, 0, 0.1, 0, 0.9], [2.4, -0.35, 0, 1.2, 0, 0.1, 0, 1.2], [2.6, -0.35, 0, 1.2, 0, 0.1, 0, 0.6]],
    laco: [[2.38, 0, 0, 0, 0, 0, 0, 0], [2.55, 0, 0, 0, 0, 0, 0, 1.5, 'r'], [2.7, 0, 0, 0, 0, 0, 0, 1.15]], estrela: [[2.5, 1.25, 2.3, 1, 0, 0, 0, 0], [2.65, 1.25, 2.3, 1, 0, 0, 0.5, 1.3], [3, 1.25, 2.3, 1, 0, 0, 1.3, 0]] },
  ossos: {
    rabo_1: [[0.3, 0, 0, 0], [1, 0, -0.75, 0], [4, 0, -0.75, 0]], rabo_5: [[0.3, 0, 0, 0], [1, 0, 0, 0.3], [2.7, 0, 0, 0.3], [3.2, 0, 0, 0]],
    peito: [[0, 0, 0, 0], [1, 0.1, 0.2, 0], [2.6, 0.1, 0.2, 0], [3.2, 0, 0, 0], [4, 0, 0, 0]],
    cabeca: [[0, 0.2, 0, 0], [0.4, 0.2, 0, 0], [0.9, 0.16, 0.55, -0.1], [2.6, 0.2, 0.5, -0.12], [3, -0.02, 0.3, 0.1], [3.5, -0.05, 0, 0.12], [4, -0.05, 0, 0.12]],
    braco_D: [[0.9, 0, 0, 0], [1.3, -1.15, 0, 0.5], ...[1.6, 1.85, 2.1].flatMap((t) => [[t, -1.35, 0, 0.42], [t + 0.12, -1.1, 0, 0.58]]), [2.4, -1.35, 0, 0.3, 'r'], [3, 0, 0, 0]],
    antebraco_D: [[0.9, 0, 0, 0], [1.3, -0.5, 0, 0], [2.2, -0.5, 0, 0], [2.4, -0.9, 0, 0, 'r'], [3, 0, 0, 0]], pata_D: [[0.9, 0, 0, 0], [1.3, 0.4, 0, 0], [2.4, 0.4, 0, 0], [3, 0, 0, 0]],
  },
  rosto: { olhar_D: [[0.4, 0], [0.7, 0.9], [2.6, 0.9], [2.8, 0]], ...junto('piscar', [[1.2, 0], [1.4, 0.3], [2.4, 0.3], [2.6, 0], [3.4, 0], [3.6, 0.35], [4, 0.35]]), lingua: [[1.3, 0], [1.5, 0.8], [2.3, 0.8], [2.4, 0]] },
};
const mostra = { // abana a ponta com o laco, para voce nao esquecer
  dura: 3.6, preso: { laco: LACO }, objetos: { laco: [[0, 0, 0, 0, 0, 0, 0, 1.15]] },
  ossos: { rabo_1: [[0, 0, -0.75, 0]], cabeca: [[0, -0.05, 0, 0.12], [1.1, 0.02, 0.3, 0], [1.8, 0.02, 0.3, 0], [2.5, -0.05, 0, 0.12]], rabo_6: [[0, 0, 0, 0], [0.4, 0, 0, 0.22], [0.8, 0, 0, -0.22], [1.2, 0, 0, 0.22], [1.6, 0, 0, -0.22], [2, 0, 0, 0]] },
  rosto: junto('piscar', [[0, 0.35], [2.6, 0.35], [2.8, 1], [3, 1], [3.3, 0.35]]),
};

// Um aviso escorrega para fora da pilha; ele pisa, devolve para baixo e finge que nao viu nada.
const senta = {
  dura: 5, foco: true, desloca: [[0, 0, 0.42, 0]],
  objetos: { papeis: [[0, 0, 0, 0, 0, 0, 0, 1]], cartao: [[0, 0.75, 0.15, 0.72, 0, -0.3, 0, 1], [0.35, 0.75, 0.15, 0.72, 0, -0.3, 0, 1], [0.5, 1, 0.13, 0.9, 0, -0.45, 0, 1, 'r'], [0.8, 1, 0.13, 0.9, 0, -0.45, 0, 1], [0.95, 1.16, 0.11, 0.98, 0, -0.55, 0, 1, 'r'], [2.2, 1.16, 0.11, 0.98, 0, -0.55, 0, 1], [2.75, 0.75, 0.15, 0.72, 0, -0.3, 0, 1]] },
  ossos: {
    cabeca: [[0, -0.06, 0, 0.05], [0.5, -0.06, 0, 0.05], [0.8, 0.3, 0.42, -0.05], [1.5, 0.34, 0.42, -0.05], [2.8, 0.3, 0.38, -0.05], [3.2, -0.1, 0, 0.12], [4.6, -0.1, 0, 0.12], [5, -0.06, 0, 0.05]],
    orelha_D: [[0.38, 0, 0, 0], [0.46, 0.1, 0.8, 0], [0.9, 0.1, 0.8, 0], [1, 0, 0, 0]],
    peito: [[0, 0, 0, 0], [0.9, 0.05, 0.12, 0], [2, 0.13, 0.22, -0.06], [2.8, 0.1, 0.16, -0.03], [3.3, 0, 0, 0]], quadril: [[3.2, 0, 0, 0], [3.35, 0, 0, 0.06], [3.5, 0, 0, -0.06], [3.65, 0, 0, 0.04], [3.8, 0, 0, 0]],
    braco_D: [[1.3, 0, 0, 0], [1.75, -1, 0, 0.42], [1.98, -0.42, 0, 0.52, 'a'], [2.2, -0.42, 0, 0.5], [2.75, -0.3, 0, 0.24], [3.1, 0, 0, 0]], antebraco_D: [[1.3, 0, 0, 0], [1.75, -0.7, 0, 0], [1.98, 0, 0, 0, 'a']], pata_D: [[1.3, 0, 0, 0], [1.75, 0.5, 0, 0], [1.98, 0.3, 0, 0], [3.1, 0, 0, 0]],
  },
  rosto: { ...junto('piscar', [[0, 0.35], [0.4, 0.35], [0.5, 0], [2.8, 0.15], [3.3, 0.4], [3.9, 0.4], [4.1, 1], [4.4, 1], [4.7, 0.35]]), olhar_D: [[0.4, 0], [0.5, 1], [2.9, 1], [3.1, 0]], olhar_baixo: [[0.4, 0], [0.5, 1], [2.9, 1], [3.1, 0]] },
};

// Ajeita o peso, a pata falha, some da beirada. Volta, olha para o lado e lambe a pata como se nada tivesse acontecido.
const escorrega = {
  dura: 7.4, foco: true, objetos: { prateleira: [[0, 0, 0, 0, 0, 0, 0, 1]], riscos: [[1.28, 1.75, 0.6, 1.2, 0, 0, 1.57, 0], [1.38, 1.75, 0.6, 1.2, 0, 0, 1.57, 1.5, 'r'], [1.75, 1.75, 0.8, 1.2, 0, 0, 1.57, 0]] },
  desloca: [[0, 0, 0, 0], [0.45, 0, 0, 0], [0.7, 0.25, 0, 0], [0.95, 0.75, -0.08, 0.1], [1.12, 0.95, -0.12, 0.2], [1.6, 1.5, -5, 0.4, 'a'], [2.7, 1.5, -5, 0.4], [3.1, 1.15, 0.45, 0.3, 'r'], [3.42, 0, 0, 0, 'a']],
  ossos: {
    raiz: [[0.45, 0, 0, 0], [0.7, 0, 0, 0.05], [0.95, 0, 0, -0.3], [1.12, 0, 0, -0.36], [1.6, 0, 0, -1.3, 'a'], [2.6, 0, 0, -1.3], [2.65, 0, 0, 0.25], [3.1, 0, 0, 0.25], [3.42, 0, 0, 0]],
    coluna: [[3.38, 0, 0, 0], [3.5, 0.2, 0, 0, 'r'], [3.75, 0, 0, 0]], peito: [[0.8, 0, 0, 0], [1, 0, 0, 0.3], [1.5, 0, 0, 0.3], [2.6, 0, 0, 0], [3.38, 0, 0, 0], [3.5, 0.16, 0, 0], [3.8, 0, 0, 0], [4.7, 0.12, 0.04, 0.03], [6.5, 0.12, 0.04, 0.03], [7, 0, 0, 0]],
    ...junto('braco', [[0.85, 0, 0, 0], [1, -1.5, 0, 0.2], [1.12, -1.2, 0, -0.2], [1.24, -1.6, 0, 0.2], [2.5, 0, 0, 0]]),
    braco_D: [[0.85, 0, 0, 0], [1, -1.5, 0, 0.4], [1.12, -1.1, 0, 0.8], [1.24, -1.6, 0, 0.4], [2.5, 0, 0, 0], [4.3, 0, 0, 0], [4.8, -1.02, 0, -0.22], [6.5, -1.02, 0, -0.22], [6.9, 0, 0, 0]], antebraco_D: [[4.3, 0, 0, 0], [4.8, -1.1, 0, 0], [6.5, -1.1, 0, 0], [6.9, 0, 0, 0]], pata_D: [[4.3, 0, 0, 0], [4.8, 0.7, 0, 0], [6.5, 0.7, 0, 0], [6.9, 0, 0, 0]],
    cabeca: [[0, 0, 0, 0], [0.7, 0, 0.1, 0], [1, -0.15, 0.1, 0.25], [1.5, -0.2, 0.1, 0.3], [2.6, 0, 0, 0], [3.42, 0.1, 0, 0], [3.7, -0.04, 0, 0], [3.85, -0.05, -0.5, 0.08], [4.5, -0.05, -0.5, 0.08], [4.8, 0.3, 0.12, 0.08], ...[4.9, 5.35].flatMap((t) => [[t + 0.14, 0.4, 0.1, 0.05], [t + 0.32, 0.16, 0.16, 0.12]]), [5.85, 0.1, 0, 0.05], [6.25, 0.1, 0, 0.05], [6.45, 0.35, 0.12, 0.05], [7, 0, 0, 0]],
    ...junto('orelha', [[0.85, 0, 0, 0], [1, -0.4, 0, 0], [2.6, 0, 0, 0]]),
  },
  rosto: { pupila_aberta: [[0.75, 0], [0.95, 1], [3.6, 1], [4.2, 0]], boca_aberta: [[0.9, 0], [1.02, 0.55], [1.6, 0.55], [2, 0]], ...junto('piscar', [[3.6, 0], [3.8, 0.45], [4.7, 0.6], [5.8, 0.6], [5.95, 0.2], [6.25, 0.2], [6.4, 0.6], [7, 0]]), olhar_E: [[3.7, 0], [3.85, 0.9], [4.5, 0.9], [4.7, 0]], olhar_D: [[5.8, 0], [5.9, 0.4], [6.2, 0.4], [6.3, 0]], lingua: [4.9, 5.35].flatMap((t) => [[t, 0], [t + 0.12, 1], [t + 0.28, 1], [t + 0.38, 0]]) },
};

// De frente para a parede: ergue a pata, a sombra copia atrasada, ele tenta pegar, desconfia e olha para voce.
const espelha = {
  dura: 7,
  ossos: {
    cabeca: [[0, 0, -0.95, 0.05], [0.8, 0, -0.95, 0.05], [1.3, -0.05, 0.35, 0], [2, -0.05, 0.35, 0.25], [2.6, -0.05, 0.35, -0.2], [3.2, 0, 0.35, 0], [4.35, -0.08, 0.35, 0], [4.55, -0.25, 0.3, 0, 'r'], [5.2, -0.15, 0.35, 0.1], [5.8, 0, -0.95, 0.05]],
    pescoco: [[0, 0, -0.65, 0], [0.8, 0, -0.65, 0], [1.3, 0, 0, 0], [5.2, 0, 0, 0], [5.8, 0, -0.65, 0]], peito: [[0, 0, -0.4, 0], [0.8, 0, -0.4, 0], [1.3, 0, 0.1, 0], [3.3, 0.05, 0.1, 0], [3.9, 0.2, 0.2, 0], [4.35, 0.2, 0.2, 0], [4.55, -0.15, 0.1, 0, 'r'], [5.2, 0, 0.1, 0], [5.8, 0, -0.4, 0]], coluna: [[0, 0, -0.25, 0], [0.8, 0, -0.25, 0], [1.3, 0, 0, 0], [5.2, 0, 0, 0], [5.8, 0, -0.25, 0]],
    braco_E: [[2.9, 0, 0, 0], [3.4, -1.5, 0, -0.75], [3.75, -1.5, 0, -0.75], [3.9, -1.9, 0, -0.95, 'r'], [4.05, -1.55, 0, -0.75], [4.2, -1.9, 0, -0.95, 'r'], [4.4, -1.5, 0, -0.7], [4.65, 0, 0, 0]], antebraco_E: [[2.9, 0, 0, 0], [3.4, -0.6, 0, 0], [3.9, -0.1, 0, 0], [4.05, -0.6, 0, 0], [4.2, -0.1, 0, 0], [4.65, 0, 0, 0]],
    ...junto('orelha', [[1.2, 0, 0, 0], [1.5, 0.15, 0, 0], [4.35, 0.15, 0, 0], [4.5, -0.45, 0, 0, 'r'], [5.3, -0.2, 0, 0], [6, 0, 0, 0]]),
  },
  escala: { rabo_3: [[4.4, 1], [4.55, 1.22, 'r'], [5.4, 1.18], [6.2, 1]] },
  rosto: { ...junto('piscar', [[0, 0.3], [1, 0], [5.6, 0], [5.9, 0.3], [6.2, 0.3], [6.4, 0.8], [6.6, 0.8], [6.9, 0.3]]), pupila_aberta: [[1, 0], [1.4, 0.8], [5, 1], [6, 0]] },
};

// Conversa por voz: camera de perto, so rosto, cabeca e orelhas. As tres trocam entre si a qualquer momento sem salto.
const escutaVoz = { // orelhas procuram o som e travam; a cabeca inclina, acena duas vezes, o olho nao sai de voce
  dura: 7.2,
  ossos: {
    orelha_E: [[0, 0.1, 0, 0], [0.5, 0.1, 0, 0], [0.62, 0.15, -0.6, 0.05], [1.9, 0.15, -0.6, 0.05], [2.02, 0.12, 0.45, 0], [4.4, 0.12, 0.45, 0], [4.55, 0.1, -0.3, 0], [5.2, 0.1, -0.3, 0], [5.4, 0.1, 0, 0]],
    orelha_D: [[0, 0.1, 0, 0], [1, 0.1, 0, 0], [1.12, 0.15, 0.6, -0.05], [2.4, 0.15, 0.6, -0.05], [2.52, 0.12, -0.45, 0], [5.3, 0.12, -0.45, 0], [5.45, 0.1, 0.3, 0], [6.3, 0.1, 0.3, 0], [6.5, 0.1, 0, 0]],
    cabeca: [[0, 0.02, 0, 0], [0.7, 0.02, 0, 0], [1.05, 0.05, -0.06, 0.25], [1.25, 0.03, -0.05, 0.2], [2.6, 0.03, -0.05, 0.2], [2.8, 0.14, -0.05, 0.19], [3, 0.02, -0.05, 0.2], [3.18, 0.11, -0.05, 0.19], [3.4, 0.03, -0.04, 0.18], [4.3, 0.03, 0.06, -0.21], [4.5, 0.02, 0.05, -0.17], [6, 0.02, 0.05, -0.17], [6.2, 0.12, 0.04, -0.14], [6.45, 0.01, 0.02, -0.06], [7.2, 0.02, 0, 0]],
    pescoco: [[0, 0.06, 0, 0], [1.05, 0.09, 0, 0.05], [3.4, 0.09, 0, 0.05], [4.3, 0.09, 0, -0.05], [6.2, 0.09, 0, -0.05], [7.2, 0.06, 0, 0]],
  },
  rosto: { pupila_aberta: [[0, 0.5], [0.8, 0.85], [2.6, 0.6], [4.3, 0.95], [6, 0.6], [7.2, 0.5]], ...junto('piscar', [[2.7, 0], [2.8, 1], [2.9, 1], [3.05, 0]]) },
};
const pensaVoz = { // olha para cima e para o lado, desconfia de um olho, troca de lado, confere voce e volta a pensar
  dura: 8,
  ossos: {
    cabeca: [[0, -0.02, 0, 0], [0.6, -0.12, -0.24, 0.12], [0.8, -0.1, -0.22, 0.1], [2.5, -0.1, -0.22, 0.14], [3.2, -0.1, 0.24, -0.12], [3.4, -0.08, 0.22, -0.1], [4.9, -0.1, 0.22, -0.16], [5.4, 0.04, 0, -0.05], [6.2, 0.04, 0, -0.05], [6.8, 0.08, -0.14, 0.06], [7.5, 0.06, -0.12, 0.06], [8, -0.02, 0, 0]],
    orelha_E: [[0.9, 0, 0, 0], [1.02, 0.1, -0.5, 0.1], [1.7, 0.1, -0.5, 0.1], [1.85, 0, 0, 0], [3.9, 0, 0, 0], [4, -0.2, -0.3, 0.25], [4.8, -0.2, -0.3, 0.25], [5, 0, 0, 0], [6.9, 0, 0, 0], [7.02, 0.1, -0.4, 0], [7.3, 0, 0, 0]],
    orelha_D: [[1.7, 0, 0, 0], [1.82, 0.1, 0.5, -0.1], [2.5, 0.1, 0.5, -0.1], [2.65, 0, 0, 0], [3.3, 0, 0, 0], [3.42, 0.1, 0.4, 0], [3.8, 0, 0, 0], [5.2, 0, 0, 0], [5.32, 0.1, -0.3, 0], [5.9, 0, 0, 0]],
    pescoco: [[0, 0, 0, 0], [0.7, -0.03, -0.06, 0.02], [2.5, -0.03, -0.06, 0.02], [3.3, -0.03, 0.06, -0.02], [4.9, -0.03, 0.06, -0.02], [5.4, 0.04, 0, 0], [8, 0, 0, 0]],
  },
  rosto: {
    olhar_cima: [[0.1, 0], [0.35, 1], [4.8, 1], [5, 0]], olhar_E: [[0.1, 0], [0.35, 1], [2.45, 1], [2.65, 0], [6.4, 0], [6.6, 0.8], [7.5, 0.8], [7.7, 0]], olhar_D: [[2.5, 0], [2.75, 1], [4.8, 1], [5, 0]], olhar_baixo: [[6.4, 0], [6.6, 0.8], [7.5, 0.8], [7.7, 0]],
    pupila_aberta: [[0, 0.3], [0.6, 0], [2.5, 0.2], [3.1, 0.7], [4.4, 0.1], [5.1, 0.8], [6.2, 0.4], [8, 0.3]], pupila_fina: [[0.8, 0], [1.5, 0.5], [2.4, 0.3], [2.8, 0]],
    piscar_E: [[1, 0], [1.4, 0.42], [2.4, 0.42], [2.5, 1], [2.6, 1], [2.75, 0]], piscar_D: [[2.35, 0], [2.5, 1], [2.6, 1], [2.75, 0], [3.7, 0], [4, 0.42], [4.75, 0.42], [4.9, 0]],
  },
};
// Sem gato.voz, a boca segue estas silabas; com gato.voz (0 a 1), segue o volume.
const silabas = [[0.1, 0.6], [0.32, 0.35], [0.52, 0.85], [0.84, 0.45], [1.06, 0.7], [1.3, 0.3], [1.85, 0.75], [2.08, 0.4], [2.3, 0.6], [2.52, 0.95], [2.86, 0.4], [3.08, 0.55], [3.7, 0.7], [3.92, 0.5], [4.14, 0.9], [4.46, 0.35], [4.68, 0.6]];
const VOZ = [[0, 0], ...silabas.flatMap(([t, v]) => [[t, 0.06], [t + 0.07, v, 'r'], [t + 0.19, 0.1]]), [5, 0]];
const fala = {
  dura: 5.6, voz: true,
  ossos: {
    cabeca: [[0, 0, 0, 0], [0.55, 0.05, 0.05, 0.07], [1.1, -0.03, 0.05, 0.09], [1.6, 0, 0, 0.03], [1.9, -0.04, -0.1, -0.05], [2.55, 0.06, -0.12, -0.1], [3.2, -0.02, -0.06, -0.05], [3.7, -0.04, 0.03, 0.03], [4.15, 0.07, 0.06, 0.12], [4.9, 0.02, 0.03, 0.07], [5.6, 0, 0, 0]],
    peito: [[0, 0, 0, 0], [0.55, 0.03, 0.02, 0.01], [1.6, 0, 0, 0], [2.55, 0.04, -0.03, -0.01], [3.4, 0, 0, 0], [4.15, 0.04, 0.02, 0.01], [5.6, 0, 0, 0]],
    orelha_E: [[1.4, 0, 0, 0], [1.5, 0.1, -0.45, 0], [1.75, 0, 0, 0], [4.05, 0, 0, 0], [4.15, 0.14, 0, 0.12], [4.5, 0, 0, 0]], orelha_D: [[2.4, 0, 0, 0], [2.52, 0.14, 0, -0.14], [2.9, 0, 0, 0], [5, 0, 0, 0], [5.1, 0.1, 0.45, 0], [5.4, 0, 0, 0]],
  },
  rosto: { ...junto('piscar', [[0.4, 0], [0.55, 0.3], [0.9, 0], [2.4, 0], [2.52, 0.35], [2.85, 0.1], [3.3, 0], [3.38, 1], [3.45, 1], [3.6, 0], [4.05, 0], [4.15, 0.3], [4.6, 0]]), olhar_E: [[1.7, 0], [1.85, 0.4], [2.3, 0.4], [2.45, 0]], pupila_aberta: [[0, 0.35], [2.5, 0.7], [3.4, 0.35], [4.15, 0.7], [5.6, 0.35]] },
};
// Espia por cima da borda: corte a imagem em y = 0. So cabeca e patas ficam acima.
const PATA = (s) => [-1.85, 0, s * 0.42];
const espia = {
  dura: 6, escala: { rabo_1: [[0, 0.01]] }, desloca: [[0, 0, -1.52, 0], [2.5, 0, -1.52, 0], [2.75, 0, -1.72, 0, 'r'], [3.3, 0, -1.72, 0], [3.7, 0, -1.52, 0], [6, 0, -1.52, 0]],
  ossos: {
    cabeca: [[0, 0.04, 0, 0], [0.5, 0.04, 0, 0], [0.8, 0.04, -0.3, 0.05], [1.5, 0.04, -0.3, 0.05], [1.9, 0.04, 0.3, -0.05], [2.5, 0.04, 0.3, -0.05], [2.9, 0.04, 0, 0], [4.2, 0.04, 0, 0], [4.6, 0.02, 0, 0.14], [5.5, 0.02, 0, 0.14], [6, 0.04, 0, 0]],
    orelha_E: [[2.5, 0, 0, 0], [2.7, -0.3, 0, 0.35, 'r'], [3.4, -0.3, 0, 0.35], [3.8, 0, 0, 0]], orelha_D: [[2.5, 0, 0, 0], [2.7, -0.3, 0, -0.35, 'r'], [3.4, -0.3, 0, -0.35], [3.8, 0, 0, 0]],
  },
  rosto: { olhar_E: [[0.35, 0], [0.5, 0.8], [1.5, 0.8], [1.6, 0]], olhar_D: [[1.55, 0], [1.7, 0.8], [2.5, 0.8], [2.7, 0]] },
};
const cochila = { // enrolado: o corpo inteiro sobe e desce devagar
  dura: 4.6, objetos: Object.fromEntries(Z.map(([n, i]) => [n, ronca.objetos[n].map(([t, x, y, ...r]) => [t, x - 0.25, y - 0.55, ...r])])),
  ossos: { orelha_D: [[3.1, 0, 0, 0], [3.18, 0.1, 0.7, 0.2], [3.28, 0, 0, 0]], rabo_8: [[1, 0, 0, 0], [1.4, 0, 0, 0.3], [1.8, 0, 0, 0]] },
  escala: { coluna: [[0, 1], [1.8, 1.07], [2.1, 1.07], [4.6, 1]], braco_E: [[0, 0.3]], braco_D: [[0, 0.3]] },
};

// movimentos tocam em ordem; ao acabar, volta para o indice repete (0 se faltar).
export const ESTADOS = {
  presente: { movimentos: [parado, boceja, parado, lambe] },
  ouvindo: { rosto: { pupila_aberta: 0.65 }, movimentos: [escuta] },
  pensando: { ossos: { coluna: [0.12, 0, 0], peito: [0.2, 0, 0], pescoco: [0.08, 0, 0], cabeca: [0.02, 0, 0] }, rosto: { olhar_baixo: 1 }, movimentos: [brinca, brinca, brinca, enrola, enrolado], repete: 4 },
  achou: { movimentos: [empurra] },
  dormindo: {
    calmo: true, rosto: { piscar_E: 1, piscar_D: 1 }, movimentos: [ronca],
    ossos: { raiz: [0, -0.5, 0], coluna: [0.86, 0, 0], peito: [0.68, 0, 0], pescoco: [0.1, 0, 0], cabeca: [-1.7, 0.5, 0.2], orelha_E: [-0.1, 0, 0.2], orelha_D: [-0.1, 0, -0.2], rabo_1: [0, 0.3, 0.75], rabo_4: [0, 0, -0.5], rabo_5: [0, 0, -0.5], rabo_7: [0, 0, -0.7] },
  },
  pesquisando: { ossos: {}, movimentos: [pula, fuca], repete: 1 },
  lembrete: { movimentos: [amarra, mostra], repete: 1 },
  baixando: { rosto: { piscar_E: 0.7, piscar_D: 0.7 }, movimentos: [fofo] },
  silenciado: { movimentos: [senta] },
  erro: { movimentos: [escorrega] },
  escutando: { movimentos: [escutaVoz] },
  refletindo: { movimentos: [pensaVoz] },
  falando: { movimentos: [fala] },
  espiando: { rosto: { pupila_aberta: 0.6 }, movimentos: [espia], ossos: { braco_E: PATA(-1), braco_D: PATA(1), antebraco_E: [-0.2, 0, 0], antebraco_D: [-0.2, 0, 0], pata_E: [1.95, 0, 0], pata_D: [1.95, 0, 0] } },
  enrolado: {
    calmo: true, rosto: { piscar_E: 1, piscar_D: 1 }, movimentos: [cochila],
    ossos: { raiz: [0, -0.7, 0], coluna: [0.95, 0, 0], peito: [0.75, 0.2, 0], pescoco: [0.1, 0.2, 0], cabeca: [-1.75, 0.5, 0.25], orelha_E: [-0.15, 0, 0.2], orelha_D: [-0.15, 0, -0.2], rabo_1: [0, -0.5, 0], rabo_2: [0, -0.5, -0.3], rabo_3: [0, -0.5, -0.5], rabo_4: [0, -0.4, -0.4] },
  },
  espelho: { sombra: true, ossos: { raiz: [0, 2.75, 0] }, movimentos: [espelha] },
};

const RITMO = { r: (u) => 1 - (1 - u) ** 3, a: (u) => u * u, l: (u) => u, suave: (u) => u * u * (3 - 2 * u) };
/** Valor da trilha no segundo t, para n numeros por quadro-chave. */
function ler(trilha, t, n) {
  let i = 0; while (i < trilha.length && trilha[i][0] <= t) i++;
  const b = trilha[Math.min(i, trilha.length - 1)], a = trilha[Math.max(0, i - 1)], fim = i === 0 || i === trilha.length;
  const u = fim ? 0 : (RITMO[b[n + 1]] ?? RITMO.suave)((t - a[0]) / (b[0] - a[0])), out = [];
  for (let k = 1; k <= n; k++) out.push(a[k] + (b[k] - a[k]) * u);
  return out;
}

export function criarGato(cena, cenaObjetos) {
  const ossos = {}, malhas = [], objetos = {}, base = {}, rosto = {}, soma = {};
  cena.traverse((o) => {
    if (o.isBone) { ossos[o.name] = o; base[o.name] = [0, 0, 0]; }
    if (o.isSkinnedMesh) o.frustumCulled = false; // a caixa de corte nao acompanha os ossos
    if (o.morphTargetDictionary) malhas.push(o);
  });
  const controles = Object.keys(malhas[0].morphTargetDictionary);
  for (const n of controles) rosto[n] = 0;
  for (const o of cenaObjetos ? [...cenaObjetos.children] : []) { objetos[o.name] = o; o.visible = false; }

  let alvo = ESTADOS.presente, t = 0, inicio = 0, indice = 0, noMov = 0, proxima = 2, somado = { ossos: {}, rosto: {}, escala: {}, raiz: [0, 0, 0] }, resto = somado, volume = 0;
  const mola = (forca, freio) => ({ x: 0, v: 0, ir(a, dt) { // passos curtos: estavel mesmo a 12 quadros por segundo
    for (let s = dt; s > 1e-6; s -= 1 / 60) { const h = Math.min(s, 1 / 60); this.v += ((a - this.x) * forca - this.v * freio) * h; this.x += this.v * h; } return this.x - a; } });
  const atraso = { cx: mola(190, 13), cz: mola(190, 13), rx: mola(60, 7), rz: mola(60, 7) }; // orelhas e rabo chegam depois do corpo
  return {
    ossos, objetos, controles,
    /** De 0 a 1: enche a almofada em "baixando". */
    progresso: 0,
    /** Abertura da boca em "falando": volume da voz de 0 a 1. null = silabas de demonstracao. */
    voz: null,
    get comSombra() { return !!alvo.sombra; },
    /** Nome de um dos ESTADOS, ou um objeto seu no mesmo formato, como { ossos: { cabeca: [0, 0.4, 0] } }. */
    estado(e) {
      const novo = typeof e === 'string' ? ESTADOS[e] : e;
      if (!novo) throw new Error('Estado desconhecido: ' + e);
      resto = somado; alvo = novo; inicio = t; indice = 0; noMov = 0;
    },
    /** Chame a cada quadro, dt em segundos. vivo = false mostra so a pose, para "reduzir movimento". */
    atualizar(dt, vivo = true) {
      t += dt;
      const k = 1 - Math.exp(-dt * 9), entra = RITMO.suave(Math.min(1, (t - inicio) / 0.35)), sai = 1 - entra; // entra: emenda com o estado anterior
      for (const n in ossos) {
        const a = alvo.ossos?.[n];
        for (let i = 0; i < 3; i++) base[n][i] += ((a ? a[i] : 0) - base[n][i]) * k;
        ossos[n].rotation.set(...base[n]); ossos[n].scale.setScalar(1);
      }
      for (const n of controles) { rosto[n] += ((alvo.rosto?.[n] ?? 0) - rosto[n]) * k; soma[n] = 0; }
      const osso = (n, x, y, z) => { const r = ossos[n].rotation; r.set(r.x + x, r.y + y, r.z + z); };

      const lista = alvo.movimentos ?? [NADA]; let mov = null;
      if (lista) {
        if (vivo) { noMov += dt; while (noMov >= lista[indice].dura) { noMov -= lista[indice].dura; indice = indice + 1 < lista.length ? indice + 1 : (alvo.repete ?? 0); } }
        mov = lista[indice];
        const novo = { ossos: {}, rosto: {}, escala: {}, raiz: [0, 0, 0] }, todas = (tipo) => new Set([...Object.keys(mov[tipo] ?? {}), ...(sai ? Object.keys(resto[tipo]) : [])]);
        for (const n of todas('ossos')) { const a = mov.ossos?.[n] ? ler(mov.ossos[n], noMov, 3) : [0, 0, 0], b = resto.ossos[n] ?? [0, 0, 0]; novo.ossos[n] = a.map((v, i) => v * entra + b[i] * sai); osso(n, ...novo.ossos[n]); }
        for (const n of todas('rosto')) novo.rosto[n] = (mov.rosto?.[n] ? ler(mov.rosto[n], noMov, 1)[0] : 0) * entra + (resto.rosto[n] ?? 0) * sai;
        for (const n of todas('escala')) { novo.escala[n] = (mov.escala?.[n] ? ler(mov.escala[n], noMov, 1)[0] : 1) * entra + (resto.escala[n] ?? 1) * sai; ossos[n].scale.setScalar(novo.escala[n]); }
        novo.raiz = (mov.desloca ? ler(mov.desloca, noMov, 3) : [0, 0, 0]).map((v, i) => v * entra + resto.raiz[i] * sai); ossos.raiz.position.set(...novo.raiz);
        if (mov.voz || volume > 0.01) { // o formato da boca passeia entre aberta, larga e redonda; a cabeca e a palpebra sentem o volume
          const quer = mov.voz ? Math.max(0, Math.min(1, this.voz ?? ler(VOZ, noMov, 1)[0])) : 0; volume += (quer - volume) * (1 - Math.exp(-dt * (quer > volume ? 38 : 20)));
          const f = Math.sin(t * 6.1) * 0.7 + Math.sin(t * 9.7 + 1) * 0.3, larga = Math.max(0, f), redonda = Math.max(0, -f), v = Math.min(1, volume * 1.15);
          for (const [n, q] of [['boca_aberta', (1 - larga * 0.7 - redonda * 0.7) * v], ['boca_larga', larga * 0.7 * v], ['boca_redonda', redonda * 0.7 * v]]) soma[n] += q;
          osso('cabeca', -0.045 * volume, 0, 0); for (const o of ['orelha_E', 'orelha_D']) osso(o, 0.07 * volume, 0, 0);
        }
        for (const n in novo.rosto) soma[n] += novo.rosto[n];
        somado = novo;
      }
      if (vivo) {
        const soma3 = (i) => ['quadril', 'coluna', 'peito'].reduce((s, n) => s + ossos[n].rotation.toArray()[i], 0), tronco = [soma3(0), soma3(2)];
        const cx = atraso.cx.ir(tronco[0] + ossos.cabeca.rotation.x + ossos.pescoco.rotation.x, dt), cz = atraso.cz.ir(tronco[1] + ossos.cabeca.rotation.z + ossos.pescoco.rotation.z, dt);
        const rx = atraso.rx.ir(tronco[0], dt), rz = atraso.rz.ir(tronco[1] + ossos.quadril.rotation.z * 2, dt), lim = (v, m) => Math.max(-m, Math.min(m, v));
        for (const o of ['orelha_E', 'orelha_D']) osso(o, lim(cx * 0.9, 0.35), 0, lim(cz * 0.8, 0.35));
        const r = Math.sin(t * 1.9); osso('peito', r * 0.014, 0, 0); osso('cabeca', -r * 0.014, 0, 0);
        const ponta = Math.max(0, Math.sin(t * 0.9)) ** 8; // rabo quieto, com uma chicotada da ponta de vez em quando
        for (let i = 2; i <= 8; i++) { const p = i / 8; osso('rabo_' + i, lim(rx * 0.5 * p, 0.25), 0, lim(rz * 0.6 * p, 0.25) + (alvo.calmo ? 0.3 : 1) * p * (Math.sin(t * 1.5 - i * 0.6) * 0.07 + ponta * Math.sin(t * 9 - i * 0.9) * (i > 5 ? 0.22 : 0.03))); }
      }
      for (const n in objetos) {
        const o = objetos[n], q = mov?.objetos?.[n], preso = mov?.preso?.[n];
        o.visible = !!q || !!preso;
        if (q) { const v = ler(q, noMov, 7); o.position.set(v[0], v[1], v[2]); o.rotation.set(v[3], v[4], v[5]); o.scale.setScalar(v[6]); o.visible = v[6] > 0.01; }
        if (preso) { const [b, x, y, z, rx, ry, rz] = preso; ossos[b].updateWorldMatrix(true, false); o.position.set(x, y, z); ossos[b].localToWorld(o.position); o.parent.worldToLocal(o.position);
          ossos[b].getWorldQuaternion(o.quaternion); o.rotateX(rx); o.rotateY(ry); o.rotateZ(rz); if (!q) o.scale.setScalar(1); }
      }
      mov?.extra?.({ t: noMov, objetos, ossos, progresso: this.progresso });
      let pisca = 0;
      if (vivo) { if (t > proxima + 0.18) proxima = t + 2 + Math.random() * 4; if (t > proxima && !mov?.foco) pisca = Math.sin(((t - proxima) / 0.18) * Math.PI); }
      for (const m of malhas) for (const n of controles) {
        const v = Math.max(0, Math.min(1, rosto[n] + soma[n]));
        m.morphTargetInfluences[m.morphTargetDictionary[n]] = n.startsWith('piscar') ? Math.max(v, pisca) : v;
      }
    },
  };
}
