import * as THREE from 'three';
import { alturaAreia, linhaMar } from './praia.js';
import { malha } from './modelos.js';
import { CAMADA_ORLA } from './props.js';
import { rng, texturaCanvas } from './util.js';

// Detalhes da areia: estrelas-do-mar, conchas e mexilhões (mar.glb), pegadas (decalques em
// canvas) e um caranguejo que anda de lado na frente das letras.

const dummy = new THREE.Object3D();

function texturaPegada() {
  return texturaCanvas(128, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = (x, y, rx, ry, a) => {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      grad.addColorStop(0, `rgba(70,48,22,${a})`);
      grad.addColorStop(0.75, `rgba(70,48,22,${a * 0.75})`);
      grad.addColorStop(1, 'rgba(70,48,22,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    g(64, 200, 30, 40, 0.55); // calcanhar
    g(62, 128, 26, 34, 0.35); // arco
    g(70, 86, 38, 36, 0.55); // planta
    [[44, 36, 11], [62, 30, 10], [79, 34, 9], [93, 42, 8], [104, 54, 7]].forEach(([x, y, r]) => g(x, y, r, r * 1.15, 0.5));
  });
}

function caminhoDePegadas(pontos, passo = 0.72) {
  const curva = new THREE.CatmullRomCurve3(pontos.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const n = Math.floor(curva.getLength() / passo);
  const lista = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const p = curva.getPointAt(t);
    const tan = curva.getTangentAt(t);
    const lado = i % 2 === 0 ? 1 : -1;
    const perp = new THREE.Vector3(-tan.z, 0, tan.x).multiplyScalar(0.11 * lado);
    lista.push({ x: p.x + perp.x, z: p.z + perp.z, dir: tan, lado });
  }
  return lista;
}

export function criarDetalhes({ modelos, palco, pontos, qualidade }) {
  const grupo = new THREE.Group();
  const aleatorio = rng(77);
  const alta = qualidade === 'alta';

  // ---------- pegadas ----------
  const praiaPalco = linhaMar(palco.z);
  const deck = pontos.deck;
  const caminhos = [
    // do deck (degraus do lado do mar) até a beira
    [[deck.x - 5.3, deck.z], [deck.x - 7, deck.z - 1.5], [deck.x - 9.5, deck.z - 0.8], [linhaMar(deck.z) + 4.8, deck.z + 1]],
    // passando na frente das letras, entre a câmera e o nome
    [[praiaPalco + 9, palco.z + 13], [praiaPalco + 6.2, palco.z + 6], [praiaPalco + 5.4, palco.z - 1], [praiaPalco + 6, palco.z - 9], [praiaPalco + 8.5, palco.z - 15]],
  ];
  const pegadas = caminhos.flatMap((c) => caminhoDePegadas(c));
  const geoPegada = new THREE.PlaneGeometry(0.11, 0.26);
  geoPegada.rotateX(-Math.PI / 2);
  const matPegada = new THREE.MeshStandardMaterial({
    map: texturaPegada(),
    color: '#ffffff',
    transparent: true,
    depthWrite: false,
    roughness: 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const imPegadas = new THREE.InstancedMesh(geoPegada, matPegada, pegadas.length);
  pegadas.forEach((p, i) => {
    dummy.position.set(p.x, alturaAreia(p.x, p.z) + 0.012, p.z);
    dummy.rotation.set(0, Math.atan2(-p.dir.x, -p.dir.z) + (aleatorio() - 0.5) * 0.25, 0);
    dummy.scale.set(p.lado, 1, 1);
    dummy.updateMatrix();
    imPegadas.setMatrixAt(i, dummy.matrix);
  });
  imPegadas.receiveShadow = true;
  imPegadas.layers.set(CAMADA_ORLA);
  grupo.add(imPegadas);

  // ---------- estrelas, conchas e mexilhões ----------
  const tipos = ['estrela_a', 'estrela_b', 'estrela_c', 'concha', 'mexilhao'];
  const pesos = [0.08, 0.08, 0.08, 0.34, 0.42];
  const lugares = [];
  const perto = (x, z) =>
    (Math.abs(x - palco.nomeX) < 0.7 && Math.abs(z - palco.z) < 4.2) || (Math.abs(x - palco.idadeX) < 0.8 && Math.abs(z - palco.z) < 2.6);
  // em volta das letras
  for (let i = 0; lugares.length < 16 && i < 200; i++) {
    const x = praiaPalco + 1 + aleatorio() * 6;
    const z = palco.z - 7 + aleatorio() * 14;
    if (!perto(x, z)) lugares.push({ x, z, foco: true });
  }
  // em volta do deck e da lousa (na areia, fora do deck)
  for (let i = 0; i < 9; i++) lugares.push({ x: -3 + aleatorio() * 5.6, z: -9 + aleatorio() * 14, foco: true });
  // ao longo da linha molhada
  const qtdOrla = alta ? 70 : 36;
  for (let i = 0; i < qtdOrla; i++) {
    const z = -150 + aleatorio() * 270;
    lugares.push({ x: linhaMar(z) + 0.8 + aleatorio() * 3.4, z, foco: false });
  }
  const sorteio = () => {
    let r = aleatorio();
    for (let k = 0; k < pesos.length; k++) {
      if ((r -= pesos[k]) < 0) return k;
    }
    return pesos.length - 1;
  };
  const escolhidos = lugares.map((l) => ({ ...l, tipo: l.foco && aleatorio() < 0.35 ? Math.floor(aleatorio() * 3) : sorteio() }));
  tipos.forEach((nome, k) => {
    const meus = escolhidos.filter((e) => e.tipo === k);
    if (!meus.length) return;
    const fonte = malha(modelos, nome);
    const im = new THREE.InstancedMesh(fonte.geometry, fonte.material, meus.length);
    meus.forEach((e, i) => {
      const estrela = k < 3;
      dummy.position.set(e.x, alturaAreia(e.x, e.z) - (estrela ? 0.004 : 0.01), e.z);
      dummy.rotation.set(estrela ? 0 : (aleatorio() - 0.5) * 0.8, aleatorio() * Math.PI * 2, estrela ? 0 : (aleatorio() - 0.5) * 0.8);
      dummy.scale.setScalar(0.8 + aleatorio() * 0.45);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.castShadow = true;
    im.receiveShadow = true;
    im.layers.set(CAMADA_ORLA);
    grupo.add(im);
  });

  // ---------- caranguejo ----------
  const caranguejo = malha(modelos, 'caranguejo').clone();
  caranguejo.castShadow = true;
  caranguejo.layers.set(CAMADA_ORLA);
  grupo.add(caranguejo);
  const xCaranguejo = palco.nomeX + 1.4;
  const estado = { z: palco.z + 2, alvo: palco.z + 2, espera: 2, andando: false };
  const atualizarCaranguejo = (t, dt) => {
    if (!dt) return;
    if (estado.andando) {
      const passo = Math.sign(estado.alvo - estado.z) * 0.55 * dt;
      if (Math.abs(estado.alvo - estado.z) <= Math.abs(passo)) {
        estado.z = estado.alvo;
        estado.andando = false;
        estado.espera = 1.5 + Math.random() * 3.5;
      } else {
        estado.z += passo;
      }
    } else if ((estado.espera -= dt) <= 0) {
      estado.alvo = THREE.MathUtils.clamp(estado.z + (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 1.6), palco.z - 5, palco.z + 5);
      estado.andando = true;
    }
    const balanco = estado.andando ? Math.abs(Math.sin(t * 28)) * 0.012 : 0;
    caranguejo.position.set(xCaranguejo, alturaAreia(xCaranguejo, estado.z) + balanco, estado.z);
    caranguejo.rotation.set(0, Math.PI / 2 + Math.sin(t * 0.7) * 0.15, estado.andando ? Math.sin(t * 28) * 0.04 : 0);
  };

  return {
    grupo,
    update(t, dt) {
      atualizarCaranguejo(t, dt);
    },
  };
}
