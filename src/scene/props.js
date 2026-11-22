import * as THREE from 'three';
import { alturaAreia, linhaMar } from './praia.js';
import { geometriaGuardaSol } from './kiosk.js';
import { fbm, rng } from './util.js';

const dummy = new THREE.Object3D();

// Barracas espalhadas pela areia ao longo da praia, cangas coloridas e restinga atrás.
export function criarCenario({ qualidade }) {
  const grupo = new THREE.Group();
  const aleatorio = rng(2026);

  // ---------- Guarda-sóis da praia ----------
  const paleta = [
    ['#ff6b4a', '#fbf7ee'],
    ['#19b5ad', '#fbf7ee'],
    ['#ffc93c', '#fbf7ee'],
    ['#2f6fd6', '#fbf7ee'],
  ];
  const posicoes = [];
  // começa um pouco à frente da câmera e segue longe ao longo da praia
  for (let z = 4; z > -520; z -= 5 + aleatorio() * 9) {
    if (z > -22 && z < 6 && aleatorio() < 0.6) continue; // deixa a frente da câmera mais limpa
    const n = 1 + Math.floor(aleatorio() * 2);
    for (let k = 0; k < n; k++) {
      const d = 4 + aleatorio() * 9; // distância da linha do mar
      const x = linhaMar(z) + d;
      if (x > 1 && z > -24 && z < 2) continue; // não invadir o deck
      posicoes.push({ x, z: z + (aleatorio() - 0.5) * 3, cor: Math.floor(aleatorio() * paleta.length), inclina: (aleatorio() - 0.5) * 0.25 });
    }
  }

  const hasteGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.3, 5);
  hasteGeo.translate(0, 1.15, 0);
  const haste = new THREE.InstancedMesh(hasteGeo, new THREE.MeshStandardMaterial({ color: '#eeeeee', roughness: 0.6 }), posicoes.length);
  const lonaMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, flatShading: true });
  const lonas = paleta.map(([a, b]) => {
    const geo = geometriaGuardaSol(1.25, 0.48, a, b, 10);
    geo.translate(0, 2.3 + 0.2, 0);
    const contagem = posicoes.filter((p) => paleta[p.cor][0] === a).length;
    const im = new THREE.InstancedMesh(geo, lonaMat, Math.max(1, contagem));
    im.count = 0;
    im.castShadow = true;
    im.receiveShadow = true;
    return im;
  });

  const cangaGeo = new THREE.PlaneGeometry(0.9, 1.7);
  cangaGeo.rotateX(-Math.PI / 2);
  const cangas = new THREE.InstancedMesh(cangaGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), posicoes.length);
  const coresCanga = ['#ff8a65', '#ffd166', '#06d6a0', '#118ab2', '#ef476f', '#ffffff'].map((c) => new THREE.Color(c));

  posicoes.forEach((p, i) => {
    const y = alturaAreia(p.x, p.z);
    dummy.position.set(p.x, y - 0.25, p.z);
    dummy.rotation.set(p.inclina, aleatorio() * 6.28, p.inclina * 0.5);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    haste.setMatrixAt(i, dummy.matrix);
    const im = lonas[p.cor];
    im.setMatrixAt(im.count++, dummy.matrix);

    dummy.position.set(p.x + 0.9 + aleatorio() * 0.5, y + 0.02, p.z + (aleatorio() - 0.5) * 1.2);
    dummy.rotation.set(0, aleatorio() * 6.28, 0);
    dummy.updateMatrix();
    cangas.setMatrixAt(i, dummy.matrix);
    cangas.setColorAt(i, coresCanga[i % coresCanga.length]);
  });
  haste.castShadow = true;
  cangas.receiveShadow = true;
  grupo.add(haste, cangas, ...lonas);

  // ---------- Restinga (vegetação baixa atrás da praia) ----------
  const qtdRestinga = qualidade === 'alta' ? 900 : 500;
  const arbustoGeo = new THREE.IcosahedronGeometry(1, 1);
  const restinga = new THREE.InstancedMesh(
    arbustoGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }),
    qtdRestinga,
  );
  const verdes = ['#4f7f3a', '#5f8f42', '#3f6b33', '#6d9a4c', '#7c8f3f'].map((c) => new THREE.Color(c));
  let colocados = 0;
  for (let tentativa = 0; tentativa < qtdRestinga * 6 && colocados < qtdRestinga; tentativa++) {
    const z = 40 - aleatorio() * 900;
    const x = linhaMar(z) + 34 + aleatorio() ** 0.7 * 160;
    if (fbm(x * 0.05, z * 0.05) < 0.42) continue; // manchas, não tapete
    const s = 0.8 + aleatorio() * 1.8;
    dummy.position.set(x, alturaAreia(x, z) + s * 0.2, z);
    dummy.rotation.set(0, aleatorio() * 6.28, 0);
    dummy.scale.set(s * (1 + aleatorio()), s * (0.45 + aleatorio() * 0.4), s * (1 + aleatorio()));
    dummy.updateMatrix();
    restinga.setMatrixAt(colocados, dummy.matrix);
    restinga.setColorAt(colocados, verdes[Math.floor(aleatorio() * verdes.length)]);
    colocados++;
  }
  restinga.count = colocados;
  restinga.castShadow = qualidade === 'alta';
  restinga.receiveShadow = true;
  grupo.add(restinga);

  // ---------- Terra atrás da praia e a Av. Lúcio Costa (aparecem na vista do alto) ----------
  const terra = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 12000),
    new THREE.MeshStandardMaterial({ color: '#7d8c58', roughness: 1 }),
  );
  terra.rotation.x = -Math.PI / 2;
  terra.position.set(300 + 4500, 1.3, -2000);
  terra.receiveShadow = true;
  const avenida = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 6000),
    new THREE.MeshStandardMaterial({ color: '#6d6e70', roughness: 0.9 }),
  );
  avenida.rotation.x = -Math.PI / 2;
  avenida.position.set(230, 3.6, -1500);
  grupo.add(terra, avenida);

  // ---------- Morros ao fundo e ilhas no horizonte ----------
  const morroMat = new THREE.MeshStandardMaterial({ color: '#56745c', roughness: 1, flatShading: true });
  const morro = (x, z, raio, altura, semente) => {
    const r = rng(semente);
    const geo = new THREE.IcosahedronGeometry(1, 3);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    const desvio = r() * 100;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // deslocamento em função da posição: vértices repetidos andam juntos (sem rachaduras)
      const amp = 1 + (fbm(v.x * 1.7 + desvio, v.z * 1.7 + v.y * 1.3) - 0.5) * 0.45;
      v.multiplyScalar(amp);
      v.y = Math.max(v.y, -0.05);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, morroMat);
    m.position.set(x, -altura * 0.08, z);
    m.scale.set(raio, altura, raio * 0.8);
    return m;
  };
  grupo.add(
    morro(160, -2300, 380, 260, 1),
    morro(-60, -2600, 300, 340, 2), // pedra ao fundo da orla
    morro(420, -2200, 260, 180, 3),
    morro(-900, -900, 140, 70, 4), // ilhas no mar
    morro(-1100, -700, 80, 40, 5),
    morro(-1300, 300, 120, 55, 6),
  );

  return { grupo };
}
