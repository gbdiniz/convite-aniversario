import * as THREE from 'three';
import { carregarGlb } from './modelos.js';
import { alturaAreia } from './praia.js';
import { rng, texturaCanvas } from './util.js';

// O quiosque, o deck, a mobília, a churrasqueira e a lousa vêm de public/models/quiosque.glb,
// gerado por blender/quiosque.py (npm run modelos). Aqui ficam só:
// - os textos das placas (desenhados em canvas a partir do config, aplicados nas faces *_face)
// - o que é animado: bandeirinhas e balões
// - a posição do conjunto na praia e os pontos (âncoras) usados pelas paradas da câmera

// Marca (gabrieldiniz_dev): placas e textos do cenário usam estes tons
const MARCA = {
  papel: '#fff4ee',
  tinta: '#0f0f0f',
  sienna: '#e85d2a',
  ferrugem: '#b8401a',
  ardosia: '#1f1c18', // preto quente da lousa
};
const INTER = '"Inter Variable", sans-serif';

// A praia continua colorida (bandeirinhas e balões)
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

// ---------------------------------------------------------------- texturas dos textos

function texturaPlaca(fonte) {
  return texturaCanvas(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = MARCA.papel;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = MARCA.tinta;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // o nome precisa caber antes do selo "ILHA 19": mede e reduz a fonte se passar
    const largura = w - 214 - 40 - 28;
    let corpo = 132;
    ctx.font = `700 ${corpo}px ${fonte}`;
    while (ctx.measureText('CARIOCLASSICO').width > largura && corpo > 60) {
      corpo -= 4;
      ctx.font = `700 ${corpo}px ${fonte}`;
    }
    ctx.fillText('CARIOCLASSICO', 40, 150);
    ctx.fillStyle = MARCA.ferrugem;
    ctx.font = `500 34px ${INTER}`;
    ctx.letterSpacing = '9px';
    ctx.fillText('BEACH', 44, 212);
    ctx.letterSpacing = '0px';
    const sx = w - 214;
    ctx.fillStyle = MARCA.sienna;
    ctx.beginPath();
    ctx.roundRect(sx, 36, 178, 184, 18);
    ctx.fill();
    ctx.fillStyle = MARCA.papel;
    ctx.textAlign = 'center';
    ctx.font = `500 30px ${INTER}`;
    ctx.letterSpacing = '7px';
    ctx.fillText('ILHA', sx + 92, 92);
    ctx.letterSpacing = '0px';
    ctx.font = `700 112px ${fonte}`;
    ctx.fillText('19', sx + 89, 196);
  });
}

function texturaReservado(fonte) {
  return texturaCanvas(512, 256, (ctx, w, h) => {
    ctx.fillStyle = MARCA.tinta;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = MARCA.sienna;
    ctx.lineWidth = 8;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    ctx.fillStyle = MARCA.papel;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 104px ${fonte}`;
    ctx.fillText('RESERVADO', w / 2, 140);
    ctx.fillStyle = MARCA.sienna;
    ctx.font = `500 26px ${INTER}`;
    ctx.letterSpacing = '6px';
    ctx.fillText('NIVER DO GABRIEL', w / 2, 200);
    ctx.letterSpacing = '0px';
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
  g.textBaseline = 'alphabetic';
  g.fillStyle = MARCA.papel;
  g.font = `700 66px ${fonte}`;
  g.fillText('DOMINGO', 256, 128);
  g.fillStyle = MARCA.sienna;
  g.font = `700 236px ${fonte}`;
  g.fillText('6/12', 256, 366);
  g.fillStyle = MARCA.papel;
  g.font = `700 58px ${fonte}`;
  g.fillText('A PARTIR DAS 11H', 256, 456);
  g.strokeStyle = MARCA.papel;
  g.lineWidth = 5;
  g.beginPath();
  for (let x = 96; x <= 416; x += 8) g.lineTo(x, 506 + Math.sin(x * 0.12) * 7);
  g.stroke();
  g.fillStyle = MARCA.sienna;
  g.font = `500 30px ${INTER}`;
  g.letterSpacing = '7px';
  g.fillText('NIVER DO GABRIEL', 256, 586);
  g.letterSpacing = '0px';
  g.strokeStyle = MARCA.sienna;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(444, 60, 22, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(444 + Math.cos(a) * 32, 60 + Math.sin(a) * 32);
    g.lineTo(444 + Math.cos(a) * 44, 60 + Math.sin(a) * 44);
    g.stroke();
  }
  efeitoGiz(g, giz.width, giz.height, aleatorio);

  // só a ardósia (preto quente): a moldura de madeira é geometria do modelo
  return texturaCanvas(512, 672, (ctx, w, h) => {
    ctx.fillStyle = MARCA.ardosia;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(255,244,238,${0.015 + aleatorio() * 0.03})`;
      ctx.beginPath();
      ctx.ellipse(aleatorio() * w, aleatorio() * h, 40 + aleatorio() * 90, 14 + aleatorio() * 30, aleatorio() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(giz, 0, 0);
  });
}

function texturaAvisoBebidas(fonte) {
  return texturaCanvas(512, 320, (ctx, w, h) => {
    ctx.fillStyle = MARCA.ferrugem;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = MARCA.papel;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 118px ${fonte}`;
    ctx.fillText('BEBIDAS', w / 2, 132);
    ctx.font = `700 56px ${fonte}`;
    ctx.fillText('SÓ DO QUIOSQUE', w / 2, 206);
    ctx.font = `500 22px ${INTER}`;
    ctx.letterSpacing = '5px';
    ctx.fillText('COMPRA AQUI E CONSOME AQUI', w / 2, 270);
    ctx.letterSpacing = '0px';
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
  const gltf = await carregarGlb('/models/quiosque.glb', gerente);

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
