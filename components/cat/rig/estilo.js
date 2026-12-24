// Toque 2D em tempo real: tons chapados, recorte e contorno desenhados. Usa ShaderMaterial, entao pede WebGLRenderer.
const VERT = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float traco, firme; varying vec3 vN, vP;
void main() {
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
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
float corte(float a, float x) { float w = fwidth(x) * .7; return smoothstep(a - w, a + w, x); }
void main() {
  vec3 N = normalize(vN), V = normalize(vP), c = base;
  if (traco == 0.) {
    float borda = 1. - max(dot(N, V), 0.), luz = dot(N, normalize(vec3(-.55, .62, .56)));
    // tom claro com a beirada hachurada, como lapis
    float risco = sin((gl_FragCoord.x + gl_FragCoord.y) * PASSO) * .5 + .5;
    if (firme > 0.) {
      c = mix(c, tom, smoothstep(.15, .18, dot(N, normalize(vec3(-.62, .78, .55)))));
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

/** Copia com a normal media de cada canto. */
function arredondar(THREE, g) {
  const c = g.clone(), p = c.attributes.position, n = c.attributes.normal, soma = {}, chave = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
  for (let i = 0; i < p.count; i++) (soma[chave(i)] ??= new THREE.Vector3()).add(new THREE.Vector3().fromBufferAttribute(n, i));
  for (let i = 0; i < p.count; i++) { const v = soma[chave(i)].clone().normalize(); if (v.lengthSq() > 0.5) n.setXYZ(i, v.x, v.y, v.z); }
  return c;
}

/** Troca os materiais da cena carregada. density = pixelRatio do renderer. Devolve desfazer(). */
export function desenhar(THREE, raiz, density = 1) {
  const cor = (h) => ({ value: new THREE.Color(h) }), prontos = {}, antes = [], cascas = [];
  const mat = (nome, cores, traco) => (prontos[nome + traco] ??= new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG.replace('PASSO', (1.1 / density).toFixed(3)), side: traco ? THREE.BackSide : cores[1] ? THREE.FrontSide : THREE.DoubleSide,
    uniforms: { base: cor(cores[0]), tom: cor(cores[1] ?? cores[0]), recorte: cor(cores[2] ?? cores[0]), traco: { value: traco }, firme: { value: FIRME[nome] ?? 0 } },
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
  return () => { for (const [m, o] of antes) m.material = o; for (const c of cascas) { c.removeFromParent(); if (!c.isSkinnedMesh) c.geometry.dispose(); } for (const k in prontos) prontos[k].dispose(); };
}
