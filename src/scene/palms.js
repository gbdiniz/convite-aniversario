import * as THREE from 'three';
import { alturaAreia } from './praia.js';
import { rng, texturaCanvas } from './util.js';

function texturaFolha() {
  return texturaCanvas(512, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // folíolos diagonais dos dois lados da nervura
    for (let i = 0; i < 46; i++) {
      const x = 10 + (i / 46) * (w - 30);
      const comprimento = h * 0.48 * Math.sin(Math.PI * (0.15 + (0.85 * i) / 46));
      const tom = 32 + (i % 3) * 5;
      ctx.strokeStyle = `hsl(${100 + (i % 4) * 4}, 52%, ${tom}%)`;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      for (const lado of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x, h / 2);
        ctx.lineTo(x + comprimento * 0.55, h / 2 + lado * comprimento);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#6b7a2a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  });
}

function geometriaFolha() {
  const comprimento = 3.4;
  const geo = new THREE.PlaneGeometry(comprimento, 1.3, 12, 2);
  geo.translate(comprimento / 2, 0, 0);
  geo.rotateX(-Math.PI / 2); // deitada no plano xz, comprimento em +x
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = x / comprimento;
    pos.setY(i, -t * t * 1.7 + Math.abs(z) * 0.35); // cai na ponta e dobra em V
  }
  geo.computeVertexNormals();
  return geo;
}

function geometriaTronco(aleatorio, altura) {
  const inclinacao = 0.6 + aleatorio() * 0.9;
  const curva = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.3, 0),
    new THREE.Vector3(inclinacao * 0.15, altura * 0.35, 0),
    new THREE.Vector3(inclinacao * 0.55, altura * 0.7, 0),
    new THREE.Vector3(inclinacao, altura, 0),
  ]);
  const segmentos = 28;
  const radiais = 7;
  const geo = new THREE.TubeGeometry(curva, segmentos, 0.2, radiais, false);
  const pos = geo.attributes.position;
  const cores = [];
  const centro = new THREE.Vector3();
  const v = new THREE.Vector3();
  const claro = new THREE.Color('#9b7b57');
  const escuro = new THREE.Color('#6f5438');
  for (let i = 0; i < pos.count; i++) {
    const anel = Math.floor(i / (radiais + 1));
    const t = anel / segmentos;
    curva.getPointAt(t, centro);
    v.fromBufferAttribute(pos, i).sub(centro).multiplyScalar(1.15 - 0.5 * t).add(centro);
    pos.setXYZ(i, v.x, v.y, v.z);
    const c = anel % 2 === 0 ? claro : escuro;
    cores.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
  geo.computeVertexNormals();
  return { geo, topo: curva.getPointAt(1) };
}

export function criarCoqueiros() {
  const aleatorio = rng(42);
  const grupo = new THREE.Group();
  const folhaGeo = geometriaFolha();
  const folhaMat = new THREE.MeshStandardMaterial({
    map: texturaFolha(),
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });
  const troncoMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  const cocoMat = new THREE.MeshStandardMaterial({ color: '#6b4a24', roughness: 0.6 });
  const copas = [];

  const lugares = [
    [21, -15], [11, -17.5], [23.5, -1], [26, -9], [4, -21], [18.5, 6], [30, 4], [14, -30], [32, -20], [8, -40],
  ];
  for (const [x, z] of lugares) {
    const altura = 6.5 + aleatorio() * 3.5;
    const { geo, topo } = geometriaTronco(aleatorio, altura);
    const coqueiro = new THREE.Group();
    coqueiro.position.set(x, alturaAreia(x, z), z);
    coqueiro.rotation.y = aleatorio() * Math.PI * 2;
    const tronco = new THREE.Mesh(geo, troncoMat);
    tronco.castShadow = true;
    coqueiro.add(tronco);

    const copa = new THREE.Group();
    copa.position.copy(topo);
    const n = 9 + Math.floor(aleatorio() * 3);
    for (let i = 0; i < n; i++) {
      const folha = new THREE.Mesh(folhaGeo, folhaMat);
      folha.rotation.order = 'YZX';
      folha.rotation.y = (i / n) * Math.PI * 2 + aleatorio() * 0.3;
      folha.rotation.z = 0.25 + aleatorio() * 0.45;
      folha.scale.setScalar(0.85 + aleatorio() * 0.35);
      folha.castShadow = true;
      copa.add(folha);
    }
    for (let i = 0; i < 3; i++) {
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), cocoMat);
      coco.position.set(Math.cos(i * 2.1) * 0.22, -0.2, Math.sin(i * 2.1) * 0.22);
      copa.add(coco);
    }
    coqueiro.add(copa);
    copas.push({ copa, fase: aleatorio() * 6.28 });
    grupo.add(coqueiro);
  }

  return {
    grupo,
    update(t) {
      for (const { copa, fase } of copas) {
        copa.rotation.z = Math.sin(t * 0.9 + fase) * 0.05;
        copa.rotation.x = Math.sin(t * 0.7 + fase * 1.3) * 0.04;
      }
    },
  };
}
