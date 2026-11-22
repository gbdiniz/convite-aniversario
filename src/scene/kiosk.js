import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { alturaAreia } from './praia.js';
import { rng, texturaCanvas } from './util.js';

// O quiosque, o deck, a mobília, a churrasqueira e a lousa vêm de public/models/quiosque.glb,
// gerado por blender/quiosque.py (npm run modelos). Aqui ficam só:
// - os textos das placas (desenhados em canvas a partir do config, aplicados nas faces *_face)
// - o que é animado: bandeirinhas e balões
// - a posição do conjunto na praia e os pontos (âncoras) usados pelas paradas da câmera

const CORES = {
  branco: '#fbf7ee',
  turquesa: '#19b5ad',
  coral: '#ff6b4a',
  amarelo: '#ffc93c',
  madeira: '#9b6b43',
  oceano: '#0e3b43',
};

// Dimensões do deck no modelo (iguais às de blender/quiosque.py)
const DECK_LX = 9.6;
const DECK_LZ = 9.2;
// Raio e altura do beiral do telhado, onde as bandeirinhas se prendem
const BEIRAL_RAIO = 4.7;
const BEIRAL_Y = 2.7;

// Cone de guarda-sol com gomos alternados (cores por vértice); usado nas barracas da praia
export function geometriaGuardaSol(raio, altura, corA, corB, gomos = 12) {
  const geo = new THREE.ConeGeometry(raio, altura, gomos, 1, true).toNonIndexed();
  const cores = [];
  const a = new THREE.Color(corA);
  const b = new THREE.Color(corB);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 3) {
    let ang = 0;
    for (let k = 0; k < 3; k++) ang += Math.atan2(pos.getZ(i + k), pos.getX(i + k));
    ang /= 3;
    const gomo = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * gomos);
    const c = gomo % 2 === 0 ? a : b;
    for (let k = 0; k < 3; k++) cores.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------- texturas dos textos

function texturaPlaca(fonte) {
  return texturaCanvas(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = CORES.branco;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = CORES.oceano;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 96px ${fonte}`;
    ctx.fillText('CARIOCLASSICO', 40, h * 0.4);
    ctx.font = `700 50px ${fonte}`;
    ctx.fillStyle = CORES.coral;
    ctx.fillText('beach', 44, h * 0.78);
    const sx = w - 226;
    ctx.fillStyle = CORES.coral;
    ctx.beginPath();
    ctx.roundRect(sx, 50, 186, 156, 28);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `700 40px ${fonte}`;
    ctx.fillText('ILHA', sx + 93, 96);
    ctx.font = `800 72px ${fonte}`;
    ctx.fillText('19', sx + 93, 158);
  });
}

function texturaReservado(fonte) {
  return texturaCanvas(512, 256, (ctx, w, h) => {
    ctx.fillStyle = CORES.oceano;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = CORES.amarelo;
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 78px ${fonte}`;
    ctx.fillText('RESERVADO', w / 2, h * 0.42);
    ctx.fillStyle = CORES.amarelo;
    ctx.font = `600 40px ${fonte}`;
    ctx.fillText('niver do Gabriel', w / 2, h * 0.74);
  });
}

// Giz: apaga pontinhos do que foi desenhado para parecer escrito à mão
function efeitoGiz(ctx, w, h, aleatorio) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.25 + aleatorio() * 0.5})`;
    ctx.fillRect(aleatorio() * w, aleatorio() * h, 1 + aleatorio() * 2, 1 + aleatorio() * 2);
  }
  ctx.restore();
}

function texturaLousa(fonte) {
  const aleatorio = rng(61);
  const giz = document.createElement('canvas');
  giz.width = 512;
  giz.height = 672;
  const g = giz.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f3f1ea';
  g.font = `700 54px ${fonte}`;
  g.fillText('DOMINGO', 256, 110);
  g.fillStyle = CORES.amarelo;
  g.font = `800 196px ${fonte}`;
  g.fillText('6/12', 256, 275);
  g.fillStyle = '#f3f1ea';
  g.font = `700 46px ${fonte}`;
  g.fillText('A PARTIR DAS 11H', 256, 430);
  g.strokeStyle = '#f3f1ea';
  g.lineWidth = 5;
  g.beginPath();
  for (let x = 96; x <= 416; x += 8) g.lineTo(x, 498 + Math.sin(x * 0.12) * 7);
  g.stroke();
  g.fillStyle = CORES.coral;
  g.font = `700 42px ${fonte}`;
  g.fillText('niver do Gabriel', 256, 580);
  g.strokeStyle = CORES.amarelo;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(444, 60, 24, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(444 + Math.cos(a) * 34, 60 + Math.sin(a) * 34);
    g.lineTo(444 + Math.cos(a) * 46, 60 + Math.sin(a) * 46);
    g.stroke();
  }
  efeitoGiz(g, giz.width, giz.height, aleatorio);

  // só a ardósia: a moldura de madeira agora é geometria do modelo
  return texturaCanvas(512, 672, (ctx, w, h) => {
    ctx.fillStyle = '#26332f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.015 + aleatorio() * 0.03})`;
      ctx.beginPath();
      ctx.ellipse(aleatorio() * w, aleatorio() * h, 40 + aleatorio() * 90, 14 + aleatorio() * 30, aleatorio() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(giz, 0, 0);
  });
}

function texturaAvisoBebidas(fonte) {
  return texturaCanvas(512, 320, (ctx, w, h) => {
    ctx.fillStyle = CORES.turquesa;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 92px ${fonte}`;
    ctx.fillText('BEBIDAS', w / 2, 92);
    ctx.font = `700 46px ${fonte}`;
    ctx.fillText('só do quiosque', w / 2, 178);
    ctx.fillStyle = CORES.oceano;
    ctx.font = `600 34px ${fonte}`;
    ctx.fillText('compra aqui e consome aqui', w / 2, 252);
  });
}

// ---------------------------------------------------------------- bandeirinhas e balões

function corda(a, b, barriga, n = 24) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(Math.PI * t) * barriga;
    pts.push(p);
  }
  return pts;
}

function criarBandeirinhas(grupo, K, deck) {
  const altoPoste = 3.3;
  const sobreDeck = (x, z) => new THREE.Vector3(deck.x + x, deck.y, deck.z + z);
  const postes = [sobreDeck(-DECK_LX / 2 + 0.2, -DECK_LZ / 2 + 0.2), sobreDeck(-DECK_LX / 2 + 0.2, DECK_LZ / 2 - 0.2)];
  const madeira = new THREE.MeshStandardMaterial({ color: CORES.madeira, roughness: 0.85, flatShading: true });
  for (const p of postes) {
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, altoPoste, 8), madeira);
    poste.position.copy(p).setY(p.y + altoPoste / 2);
    poste.castShadow = true;
    grupo.add(poste);
  }
  const topo = (p) => p.clone().setY(p.y + altoPoste - 0.05);
  const beiral = (ang) => K.clone().add(new THREE.Vector3(Math.cos(ang) * BEIRAL_RAIO, BEIRAL_Y, Math.sin(ang) * BEIRAL_RAIO));
  const trechos = [
    corda(beiral(Math.PI * 1.1), topo(postes[0]), 0.55),
    corda(topo(postes[0]), topo(postes[1]), 0.7),
    corda(topo(postes[1]), beiral(Math.PI * 0.84), 0.55),
  ];
  const materialCorda = new THREE.LineBasicMaterial({ color: '#5a4a3a' });
  const bandeiras = [];
  for (const pts of trechos) {
    grupo.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), materialCorda));
    const curva = new THREE.CatmullRomCurve3(pts);
    const n = Math.round(curva.getLength() / 0.55);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      bandeiras.push({ p: curva.getPointAt(t), tan: curva.getTangentAt(t) });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.4, 0], 3));
  geo.computeVertexNormals();
  const instancias = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), bandeiras.length);
  const cores = [CORES.coral, CORES.amarelo, CORES.turquesa, CORES.branco, '#7bd389'].map((c) => new THREE.Color(c));
  bandeiras.forEach((_, i) => instancias.setColorAt(i, cores[i % cores.length]));
  instancias.castShadow = true;
  grupo.add(instancias);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qBalanco = new THREE.Quaternion();
  const eixoX = new THREE.Vector3(1, 0, 0);
  const um = new THREE.Vector3(1, 1, 1);
  return (t) => {
    bandeiras.forEach((b, i) => {
      const tanH = b.tan.clone().setY(0).normalize();
      q.setFromUnitVectors(eixoX, tanH);
      qBalanco.setFromAxisAngle(tanH, Math.sin(t * 3.1 + i * 0.9) * 0.35 + 0.15);
      q.premultiply(qBalanco);
      m4.compose(b.p, q, um);
      instancias.setMatrixAt(i, m4);
    });
    instancias.instanceMatrix.needsUpdate = true;
  };
}

function criarBaloes(grupo, mesa) {
  const coresBalao = [CORES.coral, CORES.turquesa, CORES.amarelo, CORES.branco, CORES.coral];
  const geo = new THREE.SphereGeometry(0.28, 16, 12);
  geo.scale(1, 1.2, 1);
  const baloes = [];
  const linhaPos = new Float32Array(coresBalao.length * 6);
  const linhaGeo = new THREE.BufferGeometry();
  linhaGeo.setAttribute('position', new THREE.BufferAttribute(linhaPos, 3));
  grupo.add(new THREE.LineSegments(linhaGeo, new THREE.LineBasicMaterial({ color: '#f5f5f5' })));
  const amarra = mesa.clone().add(new THREE.Vector3(-0.45, 0.8, -0.25));
  coresBalao.forEach((cor, i) => {
    const b = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cor, roughness: 0.25, metalness: 0.05 }));
    b.castShadow = true;
    const base = amarra.clone().add(new THREE.Vector3(Math.cos(i * 1.3) * 0.45, 1.9 + (i % 3) * 0.35, Math.sin(i * 1.3) * 0.45));
    baloes.push({ mesh: b, base, fase: i * 1.7 });
    grupo.add(b);
  });
  return (t) => {
    baloes.forEach((b, i) => {
      b.mesh.position.set(
        b.base.x + Math.sin(t * 0.9 + b.fase) * 0.12,
        b.base.y + Math.sin(t * 1.3 + b.fase) * 0.06,
        b.base.z + Math.cos(t * 0.7 + b.fase) * 0.12,
      );
      linhaPos.set([amarra.x, amarra.y, amarra.z, b.mesh.position.x, b.mesh.position.y - 0.33, b.mesh.position.z], i * 6);
    });
    linhaGeo.attributes.position.needsUpdate = true;
  };
}

// ---------------------------------------------------------------- conjunto do quiosque

export async function criarQuiosque({ fonte, gerente }) {
  const draco = new DRACOLoader(gerente);
  draco.setDecoderPath('/draco/');
  const loader = new GLTFLoader(gerente);
  loader.setDRACOLoader(draco);
  const gltf = await loader.loadAsync('/models/quiosque.glb');
  draco.dispose();

  const grupo = new THREE.Group();
  const modelo = gltf.scene.getObjectByName('quiosque');
  const lousa = gltf.scene.getObjectByName('lousa');

  // Posição na praia: mesmo lugar do quiosque anterior
  const K = new THREE.Vector3(15.5, 0, -8);
  K.y = alturaAreia(K.x, K.z) - 0.1;
  modelo.position.copy(K);

  const lousaPos = new THREE.Vector3(3.6, 0, 1.8);
  lousaPos.y = alturaAreia(lousaPos.x, lousaPos.z) - 0.02;
  lousa.position.copy(lousaPos);
  lousa.rotation.y = Math.atan2(-3 - lousaPos.x, 9 - lousaPos.z);
  grupo.add(modelo, lousa);

  // Textos: as faces *_face recebem a textura do canvas. Texturas de glTF usam flipY = false.
  const textos = {
    placa_face: texturaPlaca(fonte),
    lousa_face: texturaLousa(fonte),
    reservado_face: texturaReservado(fonte),
    aviso_face: texturaAvisoBebidas(fonte),
  };
  let materialBrasa = null;
  grupo.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const m = o.material;
    if (textos[m.name]) {
      const tex = textos[m.name];
      tex.flipY = false;
      tex.needsUpdate = true;
      m.map = tex;
      m.color.set('#ffffff');
      m.needsUpdate = true;
    }
    if (m.name === 'brasa') materialBrasa = m;
    if (m.name === 'lampada') o.castShadow = false;
  });

  grupo.updateMatrixWorld(true);
  // (o modelo saiu de gltf.scene ao entrar no grupo: buscar sempre no grupo)
  const mundo = (nome) => grupo.getObjectByName(nome).getWorldPosition(new THREE.Vector3());
  const deck = mundo('ancora_deck');
  const mesa = mundo('ancora_mesa');
  const ancoraChurrasqueira = grupo.getObjectByName('ancora_churrasqueira');

  const animaveis = [criarBandeirinhas(grupo, K, deck), criarBaloes(grupo, mesa)];

  return {
    grupo,
    materialBrasa,
    ancoraChurrasqueira,
    pontos: {
      quiosque: K.clone(),
      placa: mundo('ancora_placa'),
      deck,
      mesa,
      churrasqueira: mundo('ancora_churrasqueira'),
      lousa: lousaPos.clone(),
      bebidas: mundo('ancora_bebidas'),
    },
    update(t) {
      for (const f of animaveis) f(t);
    },
  };
}
