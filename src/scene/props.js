import * as THREE from 'three';
import { alturaAreia, linhaMar } from './praia.js';
import { malha } from './modelos.js';
import { fbm, rng } from './util.js';

const dummy = new THREE.Object3D();

// Camada dos objetos repetidos da orla: a câmera e a sombra veem, o reflexo da água não
// (economiza renderizar dezenas de barracas e coqueiros duas vezes por quadro).
export const CAMADA_ORLA = 1;

// Troca a cor das listras pela cor da instância, preservando o branco e o sombreado da textura.
export function materialRecolorivel(base) {
  const m = base.clone();
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#ifdef USE_COLOR
        float maxC = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
        float minC = min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b);
        float listra = smoothstep(0.06, 0.2, maxC - minC);
        diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * maxC, listra);
      #endif`,
    );
  };
  return m;
}

function instancias(fonte, qtd, recolorir = false) {
  const material = recolorir ? materialRecolorivel(fonte.material) : fonte.material;
  const im = new THREE.InstancedMesh(fonte.geometry, material, Math.max(1, qtd));
  im.count = 0;
  im.castShadow = true;
  im.receiveShadow = true;
  im.layers.set(CAMADA_ORLA);
  return im;
}

// Barracas da orla (guarda-sol, cadeiras e canga do "Beach kit", CC BY 4.0) e restinga atrás.
export function criarCenario({ qualidade, modelos }) {
  const grupo = new THREE.Group();
  const aleatorio = rng(2026);
  const leve = qualidade !== 'alta';

  // ---------- Barracas: guarda-sol + cadeiras + canga ----------
  const paleta = ['#ff6b4a', '#19b5ad', '#ffc93c', '#2f6fd6'].map((c) => new THREE.Color(c));
  const posicoes = [];
  const limiteZ = leve ? -220 : -320;
  for (let z = 4; z > limiteZ; z -= 6 + aleatorio() * 9) {
    if (z > -22 && z < 6 && aleatorio() < 0.6) continue; // frente do quiosque mais limpa
    const n = 1 + Math.floor(aleatorio() * 2);
    for (let k = 0; k < n; k++) {
      const d = 4 + aleatorio() * 9; // distância da linha do mar
      const x = linhaMar(z) + d;
      if (x > 1 && z > -24 && z < 2) continue; // não invadir o deck
      posicoes.push({ x, z: z + (aleatorio() - 0.5) * 3, cor: paleta[Math.floor(aleatorio() * paleta.length)] });
    }
  }
  // cadeiras só nas barracas mais próximas (as de longe somem na névoa)
  const zCadeiras = leve ? -90 : -150;
  const comCadeira = posicoes.filter((p) => p.z > zCadeiras);

  const sol = instancias(malha(modelos, 'guarda_sol'), posicoes.length, true);
  const cadeiras = instancias(malha(modelos, 'cadeira_praia'), comCadeira.length * 2, true);
  const cangas = instancias(malha(modelos, 'canga'), posicoes.length, true);

  for (const p of posicoes) {
    const y = alturaAreia(p.x, p.z);
    const giro = aleatorio() * Math.PI * 2;
    dummy.position.set(p.x, y - 0.12, p.z);
    dummy.rotation.set((aleatorio() - 0.5) * 0.12, giro, (aleatorio() - 0.5) * 0.12);
    dummy.scale.setScalar(0.92 + aleatorio() * 0.16);
    dummy.updateMatrix();
    sol.setColorAt(sol.count, p.cor);
    sol.setMatrixAt(sol.count++, dummy.matrix);

    // canga ao lado, virada de qualquer jeito
    const ang = aleatorio() * Math.PI * 2;
    dummy.position.set(p.x + Math.cos(ang) * 1.4, alturaAreia(p.x + Math.cos(ang) * 1.4, p.z + Math.sin(ang) * 1.4) + 0.015, p.z + Math.sin(ang) * 1.4);
    dummy.rotation.set(0, aleatorio() * Math.PI * 2, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    cangas.setColorAt(cangas.count, paleta[Math.floor(aleatorio() * paleta.length)]);
    cangas.setMatrixAt(cangas.count++, dummy.matrix);

    if (p.z > zCadeiras) {
      // uma ou duas cadeiras na sombra, viradas mais ou menos para o mar (-x)
      const qtd = 1 + (aleatorio() < 0.55 ? 1 : 0);
      for (let c = 0; c < qtd; c++) {
        const lado = (c === 0 ? 1 : -1) * (0.55 + aleatorio() * 0.35);
        const cx = p.x + 0.3 + aleatorio() * 0.4;
        const cz = p.z + lado;
        dummy.position.set(cx, alturaAreia(cx, cz) - 0.03, cz);
        dummy.rotation.set(0, -Math.PI / 2 + (aleatorio() - 0.5) * 0.8, 0);
        dummy.updateMatrix();
        cadeiras.setColorAt(cadeiras.count, p.cor);
        cadeiras.setMatrixAt(cadeiras.count++, dummy.matrix);
      }
    }
  }
  for (const im of [sol, cadeiras, cangas]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }
  cangas.castShadow = false;
  grupo.add(sol, cadeiras, cangas);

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

  // ---------- Morros ao fundo da orla ----------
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
  );

  return { grupo };
}
