// Sombra do gato na parede, com atraso e vontade propria. clone = SkeletonUtils.clone(cena do gato), feito antes de criarGato.
export function criarSombra(THREE, clone, gato, { atraso = 0.45, x = 0.95, z = -1.7, escala = 1.22 } = {}) {
  const ossos = {}, fila = [], cor = (c) => new THREE.MeshBasicMaterial({ color: c, depthWrite: false });
  const escuro = cor('#6D65B8'), claro = cor('#E9E4FF');
  clone.traverse((o) => {
    if (o.isBone) ossos[o.name] = o;
    if (!o.isMesh) return;
    const olho = o.material.name === 'olho'; o.visible = olho || o.material.name === 'corpo'; o.frustumCulled = false;
    o.material = olho ? claro : escuro; o.renderOrder = olho ? -1 : -2; // desenhada antes do gato, que cobre o que estiver na frente
  });
  clone.position.set(x, 0, z); clone.scale.set(escala, escala, 0.02);
  return {
    /** Chame depois de gato.atualizar(dt). */
    atualizar(dt) {
      clone.visible = gato.comSombra; if (!clone.visible) { fila.length = 0; return; }
      fila.push([dt, Object.entries(gato.ossos).map(([n, o]) => [n, o.rotation.toArray(), o.position.toArray(), o.scale.x])]);
      let total = fila.reduce((s, q) => s + q[0], 0); while (fila.length > 1 && total - fila[0][0] >= atraso) total -= fila.shift()[0];
      for (const [n, r, p, s] of fila[0][1]) { ossos[n].rotation.set(r[0], r[1], r[2]); ossos[n].position.set(...p); ossos[n].scale.setScalar(s); }
    },
  };
}
