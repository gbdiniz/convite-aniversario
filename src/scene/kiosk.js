import * as THREE from 'three';
import { alturaAreia } from './praia.js';
import { rng, texturaCanvas } from './util.js';

const CORES = {
  branco: '#fbf7ee',
  turquesa: '#19b5ad',
  coral: '#ff6b4a',
  amarelo: '#ffc93c',
  madeira: '#a8744a',
  madeiraClara: '#c99a6b',
  palha: '#d9b26f',
  metal: '#3a3f44',
};

const mat = (cor, extra = {}) =>
  new THREE.MeshStandardMaterial({ color: cor, roughness: 0.8, metalness: 0, flatShading: true, ...extra });

function sombra(obj) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return obj;
}

// Cone de guarda-sol com gomos alternados (cores por vértice)
export function geometriaGuardaSol(raio, altura, corA, corB, gomos = 12) {
  const geo = new THREE.ConeGeometry(raio, altura, gomos, 1, true).toNonIndexed();
  const cores = [];
  const a = new THREE.Color(corA);
  const b = new THREE.Color(corB);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 3) {
    // ângulo médio do triângulo decide o gomo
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

function guardaSol({ raio = 1.9, altura = 2.6, corA = CORES.coral, corB = CORES.branco }) {
  const g = new THREE.Group();
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, altura, 6), mat(CORES.branco));
  haste.position.y = altura / 2;
  const lona = new THREE.Mesh(
    geometriaGuardaSol(raio, raio * 0.38, corA, corB),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, flatShading: true }),
  );
  lona.position.y = altura + raio * 0.19 - 0.05;
  const topo = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(CORES.branco));
  topo.position.y = altura + raio * 0.38 - 0.02;
  g.add(haste, lona, topo);
  return sombra(g);
}

function mesa() {
  const g = new THREE.Group();
  const tampo = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 16), mat(CORES.branco));
  tampo.position.y = 0.75;
  const pe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), mat(CORES.metal));
  pe.position.y = 0.375;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 12), mat(CORES.metal));
  base.position.y = 0.015;
  g.add(tampo, pe, base);
  return sombra(g);
}

function cadeira(cor) {
  const g = new THREE.Group();
  const m = mat(cor);
  const assento = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.42), m);
  assento.position.y = 0.45;
  const encosto = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.05), m);
  encosto.position.set(0, 0.68, -0.2);
  encosto.rotation.x = -0.12;
  g.add(assento, encosto);
  for (const [x, z] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) {
    const perna = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), m);
    perna.position.set(x, 0.225, z);
    g.add(perna);
  }
  return sombra(g);
}

function texturaPlaca(fonte) {
  return texturaCanvas(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = CORES.branco;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = CORES.turquesa;
    ctx.fillRect(0, h - 26, w, 26);
    ctx.fillStyle = '#0e3b43';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 96px ${fonte}`;
    ctx.fillText('CARIOCLASSICO', 36, h * 0.38);
    ctx.font = `700 50px ${fonte}`;
    ctx.fillStyle = CORES.coral;
    ctx.fillText('beach', 40, h * 0.76);
    // selo "Ilha 19"
    const sx = w - 230;
    ctx.fillStyle = CORES.coral;
    ctx.beginPath();
    ctx.roundRect(sx, 46, 190, 132, 28);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `700 40px ${fonte}`;
    ctx.fillText('ILHA', sx + 95, 88);
    ctx.font = `800 64px ${fonte}`;
    ctx.fillText('19', sx + 95, 142);
  });
}

function texturaReservado(fonte) {
  return texturaCanvas(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0e3b43';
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

function texturaPalha() {
  const aleatorio = rng(7);
  return texturaCanvas(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = CORES.palha;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const x = aleatorio() * w;
        const y = aleatorio() * h;
        const l = 18 + aleatorio() * 40;
        ctx.strokeStyle = `hsla(${34 + aleatorio() * 10}, ${45 + aleatorio() * 20}%, ${48 + aleatorio() * 24}%, 0.7)`;
        ctx.lineWidth = 1 + aleatorio() * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (aleatorio() - 0.5) * 4, y + l);
        ctx.stroke();
      }
    },
    { repetir: true },
  );
}

function texturaTabuas() {
  const aleatorio = rng(3);
  return texturaCanvas(
    512,
    512,
    (ctx, w, h) => {
      const n = 10;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = `hsl(${26 + aleatorio() * 6}, ${38 + aleatorio() * 10}%, ${44 + aleatorio() * 10}%)`;
        ctx.fillRect(0, (i * h) / n, w, h / n);
        ctx.fillStyle = 'rgba(40,20,10,0.35)';
        ctx.fillRect(0, (i * h) / n, w, 3);
      }
    },
    { repetir: true },
  );
}

// Giz: apaga pontinhos do que foi desenhado para parecer escrito à mão na lousa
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
  // camada de giz desenhada à parte e depois composta sobre o quadro
  const giz = document.createElement('canvas');
  giz.width = 512;
  giz.height = 672;
  const g = giz.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#f3f1ea';
  g.font = `700 54px ${fonte}`;
  g.fillText('DOMINGO', 256, 120);
  g.fillStyle = CORES.amarelo;
  g.font = `800 196px ${fonte}`;
  g.fillText('6/12', 256, 280);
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
  g.fillText('niver do Gabriel', 256, 575);
  // solzinho no canto
  g.strokeStyle = CORES.amarelo;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(440, 64, 24, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(440 + Math.cos(a) * 34, 64 + Math.sin(a) * 34);
    g.lineTo(440 + Math.cos(a) * 46, 64 + Math.sin(a) * 46);
    g.stroke();
  }
  efeitoGiz(g, giz.width, giz.height, aleatorio);

  return texturaCanvas(512, 672, (ctx, w, h) => {
    ctx.fillStyle = '#7a5434';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#26332f';
    ctx.fillRect(22, 22, w - 44, h - 44);
    // manchas de giz apagado
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.015 + aleatorio() * 0.03})`;
      ctx.beginPath();
      ctx.ellipse(aleatorio() * w, aleatorio() * h, 40 + aleatorio() * 90, 14 + aleatorio() * 30, aleatorio() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(giz, 0, 0);
  });
}

function criarLousa(fonte) {
  // Cavalete em "A": as duas tábuas se encontram no topo (dobradiça em y=1,35)
  const g = new THREE.Group();
  const madeira = mat(CORES.madeira);
  const inclinacao = 0.2;
  const meia = 0.69;
  const frente = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.38, 0.05), [
    madeira, madeira, madeira, madeira,
    new THREE.MeshStandardMaterial({ map: texturaLousa(fonte), roughness: 0.95 }),
    madeira,
  ]);
  frente.position.set(0, 1.35 - meia * Math.cos(inclinacao), meia * Math.sin(inclinacao) + 0.03);
  frente.rotation.x = -inclinacao;
  const tras = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.38, 0.05), madeira);
  tras.position.set(0, 1.35 - meia * Math.cos(inclinacao), -meia * Math.sin(inclinacao) - 0.03);
  tras.rotation.x = inclinacao;
  g.add(frente, tras);
  return sombra(g);
}

function texturaAvisoBebidas(fonte) {
  return texturaCanvas(512, 320, (ctx, w, h) => {
    ctx.fillStyle = CORES.turquesa;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 36);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 92px ${fonte}`;
    ctx.fillText('BEBIDAS', w / 2, 92);
    ctx.font = `700 46px ${fonte}`;
    ctx.fillText('só do quiosque', w / 2, 178);
    ctx.fillStyle = '#0e3b43';
    ctx.font = `600 34px ${fonte}`;
    ctx.fillText('compra aqui e consome aqui', w / 2, 252);
  });
}

function criarBebidas(fonte) {
  const g = new THREE.Group();
  // isopor
  const isopor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.42), mat('#f4f6f7'));
  isopor.position.set(-0.55, 0.19, 0.05);
  const tampa = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.44), mat('#2f6fd6'));
  tampa.position.set(-0.55, 0.41, 0.05);
  g.add(isopor, tampa);
  // latinhas e copos
  const coresLata = ['#d7263d', '#2f6fd6', '#f7b32b', '#1b998b', '#d7263d'];
  coresLata.forEach((cor, i) => {
    const lata = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.13, 12), new THREE.MeshStandardMaterial({ color: cor, roughness: 0.3, metalness: 0.6 }));
    lata.position.set(0.05 + (i % 3) * 0.1, 0.065, 0.18 - Math.floor(i / 3) * 0.1);
    g.add(lata);
  });
  for (let i = 0; i < 3; i++) {
    const copo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.035, 0.14, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: '#dff3f6', roughness: 0.1, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    copo.position.set(0.42 + i * 0.11, 0.07, 0.12);
    g.add(copo);
  }
  // aviso em pé
  const aviso = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.03), [
    mat(CORES.turquesa), mat(CORES.turquesa), mat(CORES.turquesa), mat(CORES.turquesa),
    new THREE.MeshStandardMaterial({ map: texturaAvisoBebidas(fonte), roughness: 0.5 }),
    mat(CORES.turquesa),
  ]);
  aviso.position.set(0.2, 0.36, -0.12);
  aviso.rotation.x = -0.1;
  g.add(aviso);
  return sombra(g);
}

// Curva de corda com barriga (para as bandeirinhas)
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

export function criarQuiosque({ fonte }) {
  const grupo = new THREE.Group();
  const animaveis = [];

  // ---------- Quiosque ----------
  const K = new THREE.Vector3(15.5, 0, -8);
  K.y = alturaAreia(K.x, K.z) - 0.1;
  const quiosque = new THREE.Group();
  quiosque.position.copy(K);

  const balcao = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.3, 1.15, 8), mat(CORES.branco));
  balcao.position.y = 0.575;
  const faixa = new THREE.Mesh(new THREE.CylinderGeometry(3.33, 3.33, 0.16, 8), mat(CORES.turquesa));
  faixa.position.y = 0.95;
  const tampo = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.55, 0.1, 8), mat(CORES.madeiraClara));
  tampo.position.y = 1.2;
  quiosque.add(balcao, faixa, tampo);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.75, 6), mat(CORES.madeira));
    poste.position.set(Math.cos(a) * 3.1, 1.25 + 0.875, Math.sin(a) * 3.1);
    quiosque.add(poste);
  }

  const palha = texturaPalha();
  palha.repeat.set(6, 2);
  const telhado = new THREE.Mesh(
    new THREE.ConeGeometry(4.8, 1.9, 8, 1, true),
    new THREE.MeshStandardMaterial({ map: palha, roughness: 1, side: THREE.DoubleSide, flatShading: true }),
  );
  telhado.position.y = 3.0 + 0.95;
  const pinaculo = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.7, 8), mat(CORES.madeira));
  pinaculo.position.y = 3.0 + 1.9 + 0.2;
  const beiral = new THREE.Mesh(new THREE.CylinderGeometry(4.82, 4.82, 0.18, 8, 1, true), mat(CORES.coral, { side: THREE.DoubleSide }));
  beiral.position.y = 3.05;
  quiosque.add(telhado, pinaculo, beiral);

  // Placa elevada sobre o telhado, virada para a câmera (que fica em torno de x=-3, z=9)
  const direcaoCamera = new THREE.Vector3(-3, 0, 9).sub(K).setY(0).normalize();
  const placa = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 1.15, 0.12),
    [mat(CORES.branco), mat(CORES.branco), mat(CORES.branco), mat(CORES.branco), new THREE.MeshStandardMaterial({ map: texturaPlaca(fonte), roughness: 0.6 }), mat(CORES.branco)],
  );
  placa.position.copy(direcaoCamera.clone().multiplyScalar(1.2)).setY(5.7);
  placa.rotation.y = Math.atan2(direcaoCamera.x, direcaoCamera.z);
  quiosque.add(placa);
  const lateral = new THREE.Vector3(direcaoCamera.z, 0, -direcaoCamera.x);
  for (const lado of [-1, 1]) {
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), mat(CORES.madeira));
    haste.position.copy(placa.position).addScaledVector(lateral, lado * 1.7).setY(4.75);
    quiosque.add(haste);
  }

  // Banquetas do lado do mar
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.72 + i * 0.32;
    const banco = new THREE.Group();
    const assento = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 10), mat(CORES.coral));
    assento.position.y = 0.8;
    const perna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.8, 6), mat(CORES.metal));
    perna.position.y = 0.4;
    banco.add(assento, perna);
    banco.position.set(Math.cos(a) * 3.9, 0, Math.sin(a) * 3.9);
    quiosque.add(banco);
  }
  grupo.add(sombra(quiosque));

  // ---------- Deck reservado ----------
  const D = new THREE.Vector3(7.8, 0, -5.5);
  const largura = 9.6;
  const profundidade = 9.2;
  let maxAltura = -Infinity;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
    maxAltura = Math.max(maxAltura, alturaAreia(D.x + (dx * largura) / 2, D.z + (dz * profundidade) / 2));
  }
  D.y = maxAltura + 0.28;
  const tabuas = texturaTabuas();
  tabuas.repeat.set(2, 3);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(largura, 0.18, profundidade),
    [mat(CORES.madeira), mat(CORES.madeira), new THREE.MeshStandardMaterial({ map: tabuas, roughness: 0.85 }), mat(CORES.madeira), mat(CORES.madeira), mat(CORES.madeira)],
  );
  deck.position.set(D.x, D.y - 0.09, D.z);
  grupo.add(sombra(deck));

  const sobreDeck = (x, z) => new THREE.Vector3(D.x + x, D.y, D.z + z);

  // Mesas com guarda-sol e cadeiras
  const mesas = [
    { x: -1.4, z: -0.6, cores: null },
    { x: 2.3, z: 2.4, cores: [CORES.turquesa, CORES.branco] },
    { x: -2.6, z: 3.0, cores: [CORES.amarelo, CORES.branco] },
  ];
  const coresCadeira = [CORES.branco, CORES.madeiraClara];
  mesas.forEach((m, i) => {
    const p = sobreDeck(m.x, m.z);
    const mesaObj = mesa();
    mesaObj.position.copy(p);
    grupo.add(mesaObj);
    if (m.cores) {
      const gs = guardaSol({ raio: 1.9, altura: 2.55, corA: m.cores[0], corB: m.cores[1] });
      gs.position.copy(p);
      grupo.add(gs);
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + i * 0.4;
      const c = cadeira(coresCadeira[k % 2]);
      c.position.copy(p).add(new THREE.Vector3(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95));
      c.rotation.y = -a - Math.PI / 2;
      grupo.add(c);
    }
  });

  // Plaquinha "Reservado" na mesa principal
  const mesaPrincipal = sobreDeck(mesas[0].x, mesas[0].z);
  const plaquinha = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.02), [
    mat('#0e3b43'), mat('#0e3b43'), mat('#0e3b43'), mat('#0e3b43'),
    new THREE.MeshStandardMaterial({ map: texturaReservado(fonte), roughness: 0.5 }),
    mat('#0e3b43'),
  ]);
  plaquinha.position.copy(mesaPrincipal).add(new THREE.Vector3(0.1, 0.92, 0.15));
  plaquinha.rotation.y = Math.atan2(-2 - plaquinha.position.x, 16 - plaquinha.position.z);
  plaquinha.rotation.x = -0.25;
  grupo.add(sombra(plaquinha));

  // ---------- Balões na mesa principal ----------
  const coresBalao = [CORES.coral, CORES.turquesa, CORES.amarelo, CORES.branco, CORES.coral];
  const balaoGeo = new THREE.SphereGeometry(0.28, 16, 12);
  balaoGeo.scale(1, 1.2, 1);
  const baloes = [];
  const linhaPos = new Float32Array(coresBalao.length * 6);
  const linhaGeo = new THREE.BufferGeometry();
  linhaGeo.setAttribute('position', new THREE.BufferAttribute(linhaPos, 3));
  const linhas = new THREE.LineSegments(linhaGeo, new THREE.LineBasicMaterial({ color: '#f5f5f5' }));
  const amarra = mesaPrincipal.clone().add(new THREE.Vector3(-0.45, 0.8, -0.25));
  coresBalao.forEach((cor, i) => {
    const b = new THREE.Mesh(balaoGeo, new THREE.MeshStandardMaterial({ color: cor, roughness: 0.25, metalness: 0.05 }));
    b.castShadow = true;
    const base = amarra.clone().add(new THREE.Vector3(Math.cos(i * 1.3) * 0.45, 1.9 + (i % 3) * 0.35, Math.sin(i * 1.3) * 0.45));
    baloes.push({ mesh: b, base, fase: i * 1.7 });
    grupo.add(b);
  });
  grupo.add(linhas);
  animaveis.push((t) => {
    baloes.forEach((b, i) => {
      b.mesh.position.set(
        b.base.x + Math.sin(t * 0.9 + b.fase) * 0.12,
        b.base.y + Math.sin(t * 1.3 + b.fase) * 0.06,
        b.base.z + Math.cos(t * 0.7 + b.fase) * 0.12,
      );
      linhaPos.set([amarra.x, amarra.y, amarra.z, b.mesh.position.x, b.mesh.position.y - 0.33, b.mesh.position.z], i * 6);
    });
    linhaGeo.attributes.position.needsUpdate = true;
  });

  // ---------- Bandeirinhas ----------
  const altoPoste = 3.3;
  const postes = [sobreDeck(-largura / 2 + 0.2, -profundidade / 2 + 0.2), sobreDeck(-largura / 2 + 0.2, profundidade / 2 - 0.2)];
  postes.forEach((p) => {
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, altoPoste, 6), mat(CORES.madeira));
    poste.position.copy(p).setY(p.y + altoPoste / 2);
    grupo.add(sombra(poste));
  });
  const topo = (p) => p.clone().setY(p.y + altoPoste - 0.05);
  const pontoQuiosque = (ang) => K.clone().add(new THREE.Vector3(Math.cos(ang) * 4.6, 3.05, Math.sin(ang) * 4.6));
  const trechos = [
    corda(pontoQuiosque(Math.PI * 1.12), topo(postes[0]), 0.55),
    corda(topo(postes[0]), topo(postes[1]), 0.7),
    corda(topo(postes[1]), pontoQuiosque(Math.PI * 0.82), 0.55),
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
  const bandeiraGeo = new THREE.BufferGeometry();
  bandeiraGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.4, 0], 3));
  bandeiraGeo.computeVertexNormals();
  const instancias = new THREE.InstancedMesh(
    bandeiraGeo,
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }),
    bandeiras.length,
  );
  const coresBandeira = [CORES.coral, CORES.amarelo, CORES.turquesa, CORES.branco, '#7bd389'].map((c) => new THREE.Color(c));
  bandeiras.forEach((_, i) => instancias.setColorAt(i, coresBandeira[i % coresBandeira.length]));
  instancias.castShadow = true;
  grupo.add(instancias);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qBalanco = new THREE.Quaternion();
  const eixoX = new THREE.Vector3(1, 0, 0);
  const um = new THREE.Vector3(1, 1, 1);
  animaveis.push((t) => {
    bandeiras.forEach((b, i) => {
      const tanH = b.tan.clone().setY(0).normalize();
      q.setFromUnitVectors(eixoX, tanH);
      qBalanco.setFromAxisAngle(tanH, Math.sin(t * 3.1 + i * 0.9) * 0.35 + 0.15);
      q.premultiply(qBalanco);
      m4.compose(b.p, q, um);
      instancias.setMatrixAt(i, m4);
    });
    instancias.instanceMatrix.needsUpdate = true;
  });

  // Onde a churrasqueira fica (perto do quiosque, no canto do deck)
  const posChurrasqueira = sobreDeck(largura / 2 - 1.3, -profundidade / 2 + 1.1);

  // ---------- Lousa com a data (parada "Quando") ----------
  const lousaPos = new THREE.Vector3(3.6, 0, 1.8);
  lousaPos.y = alturaAreia(lousaPos.x, lousaPos.z);
  const lousa = criarLousa(fonte);
  lousa.position.copy(lousaPos);
  lousa.rotation.y = Math.atan2(-3 - lousaPos.x, 9 - lousaPos.z);
  grupo.add(lousa);

  // ---------- Bebidas no balcão (parada "Comes & bebes") ----------
  const angBalcao = Math.PI * 0.9;
  const bebidasPos = K.clone().add(new THREE.Vector3(Math.cos(angBalcao) * 3.05, 1.25, Math.sin(angBalcao) * 3.05));
  const bebidas = criarBebidas(fonte);
  bebidas.position.copy(bebidasPos);
  bebidas.rotation.y = Math.atan2(5.5 - bebidasPos.x, -10.5 - bebidasPos.z); // virado para a câmera da parada
  grupo.add(bebidas);

  return {
    grupo,
    posChurrasqueira,
    pontos: {
      quiosque: K.clone(),
      placa: K.clone().add(placa.position),
      deck: D.clone(),
      mesa: mesaPrincipal.clone(),
      churrasqueira: posChurrasqueira.clone(),
      lousa: lousaPos.clone(),
      bebidas: bebidasPos.clone(),
    },
    update(t) {
      for (const f of animaveis) f(t);
    },
  };
}
