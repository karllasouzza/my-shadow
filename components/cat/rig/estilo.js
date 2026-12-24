// Toque 2D em tempo real: tons chapados, recorte e contorno desenhados. Usa ShaderMaterial, entao pede WebGLRenderer.
const VERT = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float traco, firme; varying vec3 vN, vP;
#ifdef PELAGEM
  uniform float parte[22]; varying vec3 vR, vParte; // lugar no gato sentado e a que parte pertence: o desenho acompanha qualquer pose
#endif
void main() {
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #ifdef PELAGEM
    vR = transformed; vParte = vec3(0.);
    for (int i = 0; i < 4; i++) { float q = parte[int(skinIndex[i])]; vParte += skinWeight[i] * vec3(q == 1. ? 1. : 0., q == 2. ? 1. : 0., q == 3. ? 1. : 0.); }
  #endif
  #include <skinning_vertex>
  #include <project_vertex>
  vN = normalize(transformedNormal); vP = -mvPosition.xyz;
  // peso de caneta: grosso embaixo e a direita, fino do lado da luz, com leve tremor da mao
  float peso = .55 + .75 * smoothstep(-.7, .9, dot(vN.xy, vec2(.55, -.75))) + .22 * sin(position.x * 9. + position.y * 7.) ;
  peso = mix(peso, 1., firme); // firme = contorno grosso e igual em volta
  #ifdef FLIP_SIDED
    vN = -vN; // BackSide inverte a normal, e a casca tem de crescer para fora
  #endif
  if (traco > 0.) { mvPosition.xyz += vN * traco * peso; gl_Position = projectionMatrix * mvPosition; }
}`;
const FRAG = `
#include <common>
uniform vec3 base, tom, recorte; uniform float traco, firme; varying vec3 vN, vP;
#ifdef PELAGEM
uniform vec3 marcaA, marcaB, outraA, outraB; uniform int pelo; varying vec3 vR, vParte;
float sorte(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
float dentro(float d) { float w = fwidth(d) * .8 + .001; return 1. - smoothstep(-w, w, d); } // d < 0 = pintado
float bola(vec3 c, vec3 r) { return length((vR - c) / r) - 1.; }
float aoLongo() { return vR.y < .95 ? atan(vR.y - .95, vR.x - .75) * .75 : vR.y - .95; } // comprimento do rabo, 0 na metade
/** x = quanto da marca, y = quanto da segunda cor. */
vec2 desenho() {
  float cab = step(.5, vParte.x), perna = step(.5, vParte.y), rabo = step(.5, vParte.z), tronco = 1. - max(cab, max(perna, rabo)), ax = abs(vR.x), m = 0., n = 0.;
  float mole = .03 * sin(vR.x * 13. + vR.y * 5.) + .02 * sin(vR.y * 17. + vR.z * 9.);
  if (pelo == 1) { // pintas
    vec3 q = vR * 4.2, c = floor(q); float d = 9.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec3 o = c + vec3(i, j, k); float a = sorte(o); vec3 g = o + .5 + .5 * (vec3(a, sorte(o + 7.), sorte(o + 13.)) - .5); d = min(d, length(q - g) - (.27 + .15 * a)); }
    float limpo = cab * dentro(max(vR.y - 2.36 - .1 * ax, .02 - vR.z)); // rosto sem pintas
    m = dentro(d) * (1. - limpo) * (1. - tronco * dentro(bola(vec3(0., .95, .75), vec3(.30, .62, .75))));
  } else if (pelo == 2) { // listras
    float y = vR.y + .10 * ax + mole, faixa = abs(fract(y * 3.6) - .5), fino = smoothstep(.16, .62, atan(ax, max(vR.z + .15, -.2)) / 1.9);
    m = tronco * dentro(faixa - .20 * fino);
    m = max(m, perna * dentro(abs(fract(vR.y * 4.2 + mole) - .5) - .15) * step(.24, vR.y));
    m = max(m, rabo * dentro(abs(fract(aoLongo() * 3.4) - .5) - .21)); m = max(m, rabo * dentro(.82 - aoLongo()));
    float alto = smoothstep(2.30, 2.44, vR.y) * (1. - smoothstep(2.5, 2.75, vR.y)), testa = min(abs(vR.x) - .034 * alto, abs(ax - .135) - .030 * alto);
    float bochecha = max(abs(fract((vR.y + .25 * ax) * 7.5) - .5) - .17 * smoothstep(.50, .66, ax), abs(vR.y - 2.0) - .24);
    float nuca = max(faixa - .2, vR.z + .12);
    m = max(m, cab * max(max(dentro(testa) * step(.02, alto) * step(0., vR.z), dentro(bochecha) * step(.5, ax) * step(vR.y, 2.36)), dentro(nuca)));
  } else if (pelo == 3) { // manchas: um olho e a orelha, ombro, quadril e ponta do rabo
    float a = min(bola(vec3(.46, 2.52, .15), vec3(.44, .66, .80)), min(bola(vec3(-.62, .55, .05), vec3(.42, .42, .60)), bola(vec3(.15, 1.0, -.75), vec3(.50, .42, .45)))) + mole * 2.;
    float b = min(bola(vec3(-.54, 2.84, -.05), vec3(.40, .50, .60)), min(bola(vec3(.60, .72, .12), vec3(.30, .36, .50)), bola(vec3(-.35, 1.25, -.35), vec3(.34, .28, .40)))) + mole * 2.;
    m = dentro(a) * (1. - perna) * (1. - rabo); n = dentro(b) * (1. - perna) * (1. - rabo);
    n = max(n, rabo * dentro(.42 + mole - aoLongo())); m = max(m, perna * step(vR.x, 0.) * dentro(vR.y - .30 + mole));
  } else if (pelo == 4) { // luvas: focinho, peito, patas e ponta do rabo
    m = cab * step(0., vR.z) * dentro(min(length((vec2(ax, vR.y) - vec2(.095, 1.83)) / vec2(.20, .17)) - 1., max(ax - .07 * smoothstep(2.32, 1.95, vR.y), abs(vR.y - 2.08) - .26)) + mole * .4);
    m = max(m, cab * dentro(vR.y - 1.70 + ax * .5) * step(.0, vR.z));
    m = max(m, tronco * step(0., vR.z) * dentro(ax - (.33 - .22 * smoothstep(1.0, .35, vR.y)) + mole)); m = max(m, tronco * dentro(vR.y - .17 + mole) * step(.1, vR.z));
    m = max(m, perna * dentro(vR.y - .34 + mole)); m = max(m, rabo * dentro(.58 + mole - aoLongo()));
  } else if (pelo == 5) { // mascara: rosto, orelhas, patas e rabo
    m = cab * step(0., vR.z) * dentro(length((vec2(ax, vR.y) - vec2(0., 2.0)) / vec2(.50, .40)) - 1. + mole);
    m = max(m, cab * dentro(length((vec2(ax, vR.y) - vec2(.53, 2.84)) / vec2(.36, .44)) - 1. + mole)); m = max(m, perna * dentro(vR.y - .52 + mole * 2.)); m = max(m, tronco * dentro(vR.y - .20 + mole) * step(.1, vR.z)); m = max(m, rabo);
  }
  return vec2(m, n);
}
#endif
float corte(float a, float x) { float w = fwidth(x) * .7; return smoothstep(a - w, a + w, x); }
void main() {
  vec3 N = normalize(vN), V = normalize(vP), c = base;
  if (traco == 0.) {
    float borda = 1. - max(dot(N, V), 0.), luz = dot(N, normalize(vec3(-.55, .62, .56)));
    // tom claro com a beirada hachurada, como lapis
    float risco = sin((gl_FragCoord.x + gl_FragCoord.y) * PASSO) * .5 + .5;
    if (firme > 0.) {
      float claro = smoothstep(.15, .18, dot(N, normalize(vec3(-.62, .78, .55)))); c = mix(c, tom, claro);
      #ifdef PELAGEM
        if (pelo > 0) { vec2 d = desenho(); c = mix(c, mix(marcaA, marcaB, claro), d.x); c = mix(c, mix(outraA, outraB, claro), d.y); }
      #endif
      c = mix(c, recorte, smoothstep(.67, .70, borda) * smoothstep(.36, .42, dot(N, normalize(vec3(-.75, .55, -.45)))));
    } else {
    c = mix(c, tom, max(corte(.72, luz), corte(.56, luz) * step(.62, risco)));
    c = mix(c, recorte, corte(.60, borda) * corte(.18, dot(N, normalize(vec3(-.8, .55, 0.)))));
    c = mix(c, recorte, .55 * corte(.76, borda) * corte(.30, dot(N, normalize(vec3(.9, .2, 0.)))));
    }
  }
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
// material do GLB -> [base, tom claro, recorte]; so uma cor = chapado, sem luz
const CORES = {
  corpo: ['#1B1826', '#2D283E', '#7066BD'], palpebra: ['#1B1826', '#2D283E', '#2D283E'], la: ['#C24E45', '#F0705C', '#FFB199'], papelao: ['#A5744A', '#D9A871', '#F6D9B0'], almofada: ['#8B3F63', '#CC6B80', '#F2A6B0'], madeira: ['#7B4F3C', '#A8704F', '#D9A97F'], papel: ['#C9C3EC', '#FFFFFF', '#FFFFFF'],
  olho: ['#F3E24B'], pupila: ['#15131C'], brilho: ['#FFFFFF'], ambar: ['#DBB329'], lingua: ['#F59DB2'], ouvido: ['#CC8599'], nariz: ['#ED99A8'], boca: ['#B4526E'], tinta: ['#8F87D6'], linha: ['#5F56A3'], bigode: ['#15131C'], bochecha: ['#CC6B80'], efeito: ['#FFFFFF'],
  mato: ['#2F7A5C', '#4FA473', '#A6DD8E'], mato_longe: ['#7C8FCB', '#8CA3D3', '#8CA3D3'], relva: ['#2B6A56'], petala: ['#FFFFFF'], miolo: ['#F2B63C'], asa: ['#F58A4B'],
  furo: ['#241A20'], estampa: ['#9A6638'], coleira: ['#A93850', '#E4586A', '#FFA3AC'], medalha: ['#D08F27', '#F7C948', '#FFF0B0'], conf_a: ['#E4586A'], conf_b: ['#F7C948'], confete: ['#6FC3A0'],
};
const FIRME = { corpo: 1, palpebra: 1, la: 1, papelao: 1, papel: 1, almofada: 1, madeira: 1, mato: 1, mato_longe: 1, coleira: 1, medalha: 1 };
const TINTA = '#15131C', CONTORNO = { corpo: [TINTA, 0.034], la: [TINTA, 0.012], papelao: [TINTA, 0.03], papel: [TINTA, 0.024], almofada: [TINTA, 0.03], madeira: [TINTA, 0.03], mato: [TINTA, 0.014], coleira: [TINTA, 0.022], medalha: [TINTA, 0.02] };

// ---- Aparencia: { cor, pelo, olhos }. Cada cor: [sombra, luz]; pelo tem tambem o recorte. O preto liso de olhos amarelos e o padrao.
const BRANCA = ['#C9C3EC', '#F6F2FF'], LARANJA = ['#C2612F', '#EE9148'], ESCURA = ['#2A2438', '#433B58'];
export const CORES_DO_PELO = {
  preto: { pelo: ['#1B1826', '#2D283E', '#7066BD'], linha: '#5F56A3', marca: ['#463D68', '#62578C'], luva: BRANCA, mancha: BRANCA, outra: LARANJA },
  cinza: { pelo: ['#6A6D93', '#969BC0', '#D3D8F5'], linha: '#45486B', marca: ['#44476A', '#5E628A'], luva: BRANCA, mancha: BRANCA, outra: ['#44476A', '#5E628A'] },
  branco: { pelo: ['#BDB6DD', '#F6F3FF', '#FFFFFF'], linha: '#8A82B5', marca: ['#77709A', '#9C95BD'], luva: ['#77709A', '#9C95BD'], mancha: LARANJA, outra: ESCURA },
  laranja: { pelo: ['#C2612F', '#EE9148', '#FFD09A'], linha: '#8A3B1E', marca: ['#96411D', '#C4602A'], luva: ['#DCC3B8', '#FFF4E8'], mancha: ['#DCC3B8', '#FFF4E8'], outra: ['#7A3318', '#A04A22'] },
  creme: { pelo: ['#CDA98C', '#F5E1C6', '#FFF8EA'], linha: '#8A5F4A', marca: ['#5B4038', '#7C5A4C'], luva: ['#5B4038', '#7C5A4C'], mancha: ['#5B4038', '#7C5A4C'], outra: LARANJA },
  chocolate: { pelo: ['#4A2C2A', '#74473C', '#C99776'], linha: '#B27E66', marca: ['#2C1A1C', '#462A28'], luva: ['#CDA98C', '#F5E1C6'], mancha: ['#CDA98C', '#F5E1C6'], outra: LARANJA },
};
export const DESENHOS_DO_PELO = ['liso', 'pintas', 'listras', 'manchas', 'luvas', 'mascara'];
export const CORES_DOS_OLHOS = { amarelo: ['#F3E24B', '#DBB329'], verde: ['#A6E36F', '#62AE4B'], azul: ['#86D3F7', '#4A9BD0'], cobre: ['#F7A94E', '#CF7526'] };
export const PADRAO = { cor: 'preto', pelo: 'liso', olhos: 'amarelo' };
const PARTE = (n) => (/^(cabeca|orelha)/.test(n) ? 1 : /^(braco|antebraco|pata)/.test(n) ? 2 : n.startsWith('rabo') ? 3 : 0);

/** As variantes do app. O id fica salvo no celular: nao mude depois. */
export const APARENCIAS = {
  preto: { nome: { gato: 'preto', gata: 'preta' }, cor: 'preto', pelo: 'liso', olhos: 'amarelo' },
  frajola: { nome: { gato: 'frajola', gata: 'frajola' }, cor: 'preto', pelo: 'luvas', olhos: 'verde' },
  cinza: { nome: { gato: 'cinza', gata: 'cinza' }, cor: 'cinza', pelo: 'liso', olhos: 'cobre' },
  tigrado: { nome: { gato: 'tigrado', gata: 'tigrada' }, cor: 'cinza', pelo: 'listras', olhos: 'verde' },
  laranja: { nome: { gato: 'laranja', gata: 'laranja' }, cor: 'laranja', pelo: 'listras', olhos: 'verde' },
  branco: { nome: { gato: 'branco', gata: 'branca' }, cor: 'branco', pelo: 'liso', olhos: 'azul' },
  tricolor: { nome: { gato: 'tricolor', gata: 'tricolor' }, cor: 'branco', pelo: 'manchas', olhos: 'amarelo' },
  siames: { nome: { gato: 'siamês', gata: 'siamesa' }, cor: 'creme', pelo: 'mascara', olhos: 'azul' },
  pintado: { nome: { gato: 'pintado', gata: 'pintada' }, cor: 'creme', pelo: 'pintas', olhos: 'verde' },
  chocolate: { nome: { gato: 'chocolate', gata: 'chocolate' }, cor: 'chocolate', pelo: 'liso', olhos: 'amarelo' },
};

/** Troca a aparencia de um gato ja desenhado, na hora, sem recompilar nada. aparencia = id de APARENCIAS ou { cor, pelo, olhos }; nome desconhecido cai no padrao. */
export function vestir(raiz, aparencia = PADRAO) {
  if (typeof aparencia === 'string') aparencia = APARENCIAS[aparencia] ?? PADRAO;
  const q = CORES_DO_PELO[aparencia.cor] ?? CORES_DO_PELO.preto, i = Math.max(0, DESENHOS_DO_PELO.indexOf(aparencia.pelo)), olhos = CORES_DOS_OLHOS[aparencia.olhos] ?? CORES_DOS_OLHOS.amarelo;
  const marca = i === 3 ? q.mancha : i === 4 ? q.luva : q.marca, vistos = new Set();
  raiz.traverse((o) => {
    const m = o.material, u = m?.uniforms; if (!u?.base || vistos.has(m)) return; vistos.add(m);
    if (u.pelo) { u.base.value.set(q.pelo[0]); u.tom.value.set(q.pelo[1]); u.recorte.value.set(m.name === 'palpebra' ? q.pelo[1] : q.pelo[2]); u.pelo.value = i; u.marcaA.value.set(marca[0]); u.marcaB.value.set(marca[1]); u.outraA.value.set(q.outra[0]); u.outraB.value.set(q.outra[1]); }
    const lisa = { olho: olhos[0], ambar: olhos[1], linha: q.linha }[m.name]; if (lisa) for (const k of ['base', 'tom', 'recorte']) u[k].value.set(lisa);
  });
}

/** Copia com a normal media de cada canto. */
function arredondar(THREE, g) {
  const c = g.clone(), p = c.attributes.position, n = c.attributes.normal, soma = {}, chave = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
  for (let i = 0; i < p.count; i++) (soma[chave(i)] ??= new THREE.Vector3()).add(new THREE.Vector3().fromBufferAttribute(n, i));
  for (let i = 0; i < p.count; i++) { const v = soma[chave(i)].clone().normalize(); if (v.lengthSq() > 0.5) n.setXYZ(i, v.x, v.y, v.z); }
  return c;
}

/** Troca os materiais da cena carregada. density = pixelRatio do renderer. aparencia: como em vestir(). Devolve desfazer(). */
export function desenhar(THREE, raiz, density = 1, aparencia) {
  const cor = (h) => ({ value: new THREE.Color(h) }), prontos = {}, antes = [], cascas = [];
  const ossos = []; raiz.traverse((o) => { if (o.isSkinnedMesh && !ossos.length) ossos.push(...o.skeleton.bones.map((b) => PARTE(b.name))); });
  const temPelo = (nome, traco) => !traco && ossos.length > 0 && (nome === 'corpo' || nome === 'palpebra');
  const mat = (nome, cores, traco) => (prontos[nome + traco] ??= new THREE.ShaderMaterial({ name: traco ? 'contorno' : nome, defines: temPelo(nome, traco) ? { PELAGEM: 1 } : {},
    vertexShader: VERT, fragmentShader: FRAG.replace('PASSO', (1.1 / density).toFixed(3)), side: traco ? THREE.BackSide : cores[1] ? THREE.FrontSide : THREE.DoubleSide,
    uniforms: { base: cor(cores[0]), tom: cor(cores[1] ?? cores[0]), recorte: cor(cores[2] ?? cores[0]), traco: { value: traco }, firme: { value: FIRME[nome] ?? 0 }, ...(temPelo(nome, traco) && { parte: { value: Array.from({ length: 22 }, (_, i) => ossos[i] ?? 0) }, pelo: { value: 0 }, marcaA: cor('#000'), marcaB: cor('#000'), outraA: cor('#000'), outraB: cor('#000') }) },
  }));
  const malhas = []; raiz.traverse((o) => o.isMesh && malhas.push(o));
  for (const m of malhas) {
    const nome = m.material.name; if (!CORES[nome]) continue;
    antes.push([m, m.material]); m.material = mat(nome, CORES[nome], 0);
    if (!CONTORNO[nome]) continue;
    const casca = m.clone(false); casca.visible = true; // o objeto pode estar escondido agora
    casca.material = mat(nome, [CONTORNO[nome][0]], CONTORNO[nome][1]); casca.frustumCulled = m.frustumCulled;
    if (!m.isSkinnedMesh) casca.geometry = arredondar(THREE, m.geometry); // cantos do contorno fechados
    // o no pode ser um objeto que se move: a casca entra como filha dele, parada
    if (m.isSkinnedMesh) m.parent.add(casca); else { casca.position.set(0, 0, 0); casca.rotation.set(0, 0, 0); casca.scale.setScalar(1); m.add(casca); }
    cascas.push(casca);
  }
  if (aparencia) vestir(raiz, aparencia);
  return () => { for (const [m, o] of antes) m.material = o; for (const c of cascas) { c.removeFromParent(); if (!c.isSkinnedMesh) c.geometry.dispose(); } for (const k in prontos) prontos[k].dispose(); };
}
