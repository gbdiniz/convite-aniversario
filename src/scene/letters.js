import * as THREE from 'three';
import { gsap } from 'gsap';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { alturaAreia, linhaMar } from './praia.js';
import { rng } from './util.js';

// "Palco" das letras: na beira d'água, num trecho da praia longe do quiosque.
// As letras ficam de frente para +x (a câmera olha para o mar, em -x) e leem para -z.
export const PALCO_Z = 40;
export function palco() {
  const praia = linhaMar(PALCO_Z);
  return {
    nomeX: praia + 2.5, // areia molhada: a onda chega até aqui
    idadeX: praia - 1.2, // já na água rasa, atrás do nome
    z: PALCO_Z,
    // as linhas não ficam paralelas à tela: o nome gira com a ponta direita indo para o mar,
    // o "19" gira para o outro lado e fica um pouco à direita (z negativo = direita da tela)
    giroNome: 0.2,
    giroIdade: -0.1,
    idadeZ: -3.3, // atrás e à direita: lê-se "GABRIEL 19", com o 19 encostando no fim do nome
    centro: new THREE.Vector3(praia + 1.0, 1.4, PALCO_Z - 1.6),
  };
}

// Geometria de cada caractere, centrada no próprio eixo (para girar e achatar bonito)
// e com a base apoiada em y=0.
export function geometriasLinha(fonte, texto, tamanho, profundidade, espaco) {
  const res = fonte.data.resolution;
  const bisel = tamanho * 0.035;
  let caneta = 0;
  const itens = [];
  for (const ch of texto) {
    const glifo = fonte.data.glyphs[ch] || fonte.data.glyphs['?'];
    const avanco = (glifo.ha / res) * tamanho;
    if (ch.trim()) {
      const geo = new TextGeometry(ch, {
        font: fonte,
        size: tamanho,
        depth: profundidade,
        curveSegments: 8,
        bevelEnabled: true,
        bevelThickness: bisel,
        bevelSize: bisel * 0.8,
        bevelSegments: 3,
      });
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      const cx = (bb.min.x + bb.max.x) / 2;
      const cz = (bb.min.z + bb.max.z) / 2;
      geo.translate(-cx, bisel * 0.8, -cz);
      itens.push({ geo, x: caneta + cx });
    }
    caneta += avanco + espaco * tamanho;
  }
  const largura = caneta - espaco * tamanho;
  for (const it of itens) it.x -= largura / 2;
  return { itens, largura };
}

// Poeira de areia: um conjunto fixo de partículas reaproveitadas a cada impacto
function criarPoeira(qtd = 360) {
  const posicoes = new Float32Array(qtd * 3);
  const vidas = new Float32Array(qtd);
  const tamanhos = new Float32Array(qtd);
  const vel = new Float32Array(qtd * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posicoes, 3));
  geo.setAttribute('aVida', new THREE.BufferAttribute(vidas, 1));
  geo.setAttribute('aTamanho', new THREE.BufferAttribute(tamanhos, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uEscala: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute float aVida;
      attribute float aTamanho;
      uniform float uEscala;
      varying float vVida;
      void main() {
        vVida = aVida;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aTamanho * (1.6 - aVida * 0.6) * uEscala / -mv.z;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vVida;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * vVida * 0.75;
        if (a < 0.01) discard;
        gl_FragColor = vec4(0.86, 0.76, 0.6, a);
      }
    `,
  });
  const pontos = new THREE.Points(geo, material);
  pontos.frustumCulled = false;
  let proximo = 0;
  const aleatorio = rng(77);

  return {
    pontos,
    setAlturaTela(px) {
      material.uniforms.uEscala.value = px * 0.5;
    },
    // explosão de areia em volta de um ponto (coordenadas do mundo)
    explodir(centro, largura, forca = 1, quantidade = 40) {
      for (let k = 0; k < quantidade; k++) {
        const i = proximo;
        proximo = (proximo + 1) % qtd;
        const ang = aleatorio() * Math.PI * 2;
        const r = aleatorio() * largura * 0.5;
        posicoes[i * 3] = centro.x + Math.cos(ang) * r * 0.4;
        posicoes[i * 3 + 1] = centro.y + 0.05;
        posicoes[i * 3 + 2] = centro.z + Math.sin(ang) * r;
        const v = (1.2 + aleatorio() * 2.2) * forca;
        vel[i * 3] = Math.cos(ang) * v * 0.8;
        vel[i * 3 + 1] = (1.2 + aleatorio() * 2.4) * forca;
        vel[i * 3 + 2] = Math.sin(ang) * v;
        vidas[i] = 1;
        tamanhos[i] = 0.18 + aleatorio() * 0.3 * forca;
      }
    },
    update(_t, dt) {
      if (!dt) return;
      for (let i = 0; i < qtd; i++) {
        if (vidas[i] <= 0) continue;
        vidas[i] = Math.max(0, vidas[i] - dt * 0.9);
        vel[i * 3 + 1] -= 6 * dt;
        const arrasto = Math.exp(-dt * 2.2);
        vel[i * 3] *= arrasto;
        vel[i * 3 + 2] *= arrasto;
        posicoes[i * 3] += vel[i * 3] * dt;
        posicoes[i * 3 + 1] = Math.max(0.02, posicoes[i * 3 + 1] + vel[i * 3 + 1] * dt);
        posicoes[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aVida.needsUpdate = true;
      geo.attributes.aTamanho.needsUpdate = true;
    },
  };
}

export async function criarLetras({ nome, idade }) {
  // Oswald 700, o display do site (gabrieldiniz_dev), convertido para typeface do three
  const json = await (await fetch('/fonts/oswald-700.typeface.json')).json();
  const fonte = new Font(json);
  const p = palco();
  const grupo = new THREE.Group();
  const poeira = criarPoeira();
  grupo.add(poeira.pontos);

  // Bone Paper (creme do site) no nome e Burnt Sienna no "19". Emissivo leve: com o sol atrás,
  // a frente creme ficaria azulada só com a luz do céu.
  const branco = new THREE.MeshStandardMaterial({ color: '#fff4ee', roughness: 0.55, metalness: 0, emissive: '#fff4ee', emissiveIntensity: 0.7 });
  const coral = new THREE.MeshStandardMaterial({ color: '#e85d2a', roughness: 0.45, metalness: 0 });
  const letras = [];

  // Cada linha é montada num grupo girado para ficar de frente para +x
  const jitter = rng(7);
  function montarLinha(texto, { tamanho, profundidade, espaco, x, z = 0, giro = 0, material, peso }) {
    const linha = new THREE.Group();
    linha.rotation.y = Math.PI / 2 + giro;
    linha.position.set(x, 0, p.z + z);
    grupo.add(linha);
    const { itens, largura } = geometriasLinha(fonte, texto, tamanho, profundidade, espaco);
    for (const [indice, it] of itens.entries()) {
      const mesh = new THREE.Mesh(it.geo, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // posição final: apoiada na areia daquele ponto (um pouco enterrada)
      const mundo = new THREE.Vector3(it.x, 0, 0).applyEuler(linha.rotation).add(linha.position);
      const chao = alturaAreia(mundo.x, mundo.z) - tamanho * 0.03;
      mesh.position.set(it.x, chao, 0);
      mesh.userData.final = mesh.position.clone();
      // cada letra pousa um tiquinho torta, como se tivesse caído de verdade
      mesh.userData.rotFinal = new THREE.Euler((jitter() - 0.5) * 0.04, (jitter() - 0.5) * 0.12, (jitter() - 0.5) * 0.07);
      mesh.userData.peso = peso;
      mesh.userData.indice = indice;
      mesh.userData.tamanho = tamanho;
      mesh.visible = false;
      linha.add(mesh);
      letras.push(mesh);
    }
    return largura;
  }

  // caixa alta, como o display do site
  montarLinha(nome.toUpperCase(), { tamanho: 1.25, profundidade: 0.42, espaco: 0.03, x: p.nomeX, giro: p.giroNome, material: branco, peso: 1 });
  montarLinha(String(idade), { tamanho: 3.9, profundidade: 0.8, espaco: 0.0, x: p.idadeX, z: p.idadeZ, giro: p.giroIdade, material: coral, peso: 2.2 });

  // onde as letras ocupam a areia (para os detalhes espalhados não caírem em cima delas)
  grupo.updateMatrixWorld(true);
  const pegada = letras.map((m) => {
    const w = m.getWorldPosition(new THREE.Vector3());
    return { x: w.x, z: w.z, r: m.userData.tamanho * 0.5 };
  });
  p.ocupado = (x, z) => pegada.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + 0.25);

  const mundo = new THREE.Vector3();
  function pontoNoMundo(mesh) {
    return mesh.getWorldPosition(mundo).clone();
  }

  // Timeline da queda: letra por letra, achata no impacto, quica, levanta areia.
  // aoImpacto(peso) permite tremer a câmera no "19".
  function queda({ aoImpacto = () => {} } = {}) {
    const aleatorio = rng(19);
    const tl = gsap.timeline({ paused: true });
    const qtdNome = letras.filter((m) => m.userData.peso === 1).length;
    const fimNome = (qtdNome - 1) * 0.13 + 0.85;
    letras.forEach((mesh) => {
      const f = mesh.userData.final;
      const rf = mesh.userData.rotFinal;
      const pesado = mesh.userData.peso > 1;
      const altura = 16 + aleatorio() * 6 + (pesado ? 10 : 0);
      const tempoQueda = pesado ? 1.05 : 0.85;
      // o nome cai letra por letra; o "19" vem depois que o nome pousou
      const inicio = pesado ? fimNome + 0.3 - tempoQueda + 0.35 + mesh.userData.indice * 0.22 : mesh.userData.indice * 0.13;
      const giro = { x: (aleatorio() - 0.5) * 1.6, y: (aleatorio() - 0.5) * 2.4, z: (aleatorio() - 0.5) * 1.4 };
      const quique = pesado ? 0.25 : 0.45;

      tl.set(mesh, { visible: true }, inicio)
        .fromTo(mesh.position, { y: f.y + altura }, { y: f.y, duration: tempoQueda, ease: 'power2.in' }, inicio)
        .fromTo(mesh.rotation, giro, { x: rf.x, y: rf.y, z: rf.z, duration: tempoQueda, ease: 'power1.out' }, inicio)
        .call(() => {
          poeira.explodir(pontoNoMundo(mesh), mesh.userData.tamanho * 0.9, pesado ? 1.6 : 1, pesado ? 70 : 34);
          aoImpacto(mesh.userData.peso);
        }, null, inicio + tempoQueda)
        // achata e volta
        .to(mesh.scale, { x: 1.12, y: pesado ? 0.68 : 0.74, z: 1.12, duration: 0.07, ease: 'power2.out' }, inicio + tempoQueda)
        .to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'elastic.out(1.1, 0.35)' }, inicio + tempoQueda + 0.07)
        // quique curto
        .to(mesh.position, { y: f.y + quique, duration: 0.22, ease: 'power2.out' }, inicio + tempoQueda + 0.05)
        .to(mesh.position, { y: f.y, duration: 0.24, ease: 'bounce.out' }, inicio + tempoQueda + 0.27)
        .fromTo(mesh.rotation, { z: rf.z + (aleatorio() - 0.5) * 0.18 }, { z: rf.z, duration: 0.7, ease: 'elastic.out(1, 0.4)' }, inicio + tempoQueda + 0.05);
    });
    return tl;
  }

  // Letras já pousadas (movimento reduzido ou voltar à cena)
  function pousar() {
    for (const mesh of letras) {
      mesh.visible = true;
      mesh.position.copy(mesh.userData.final);
      mesh.rotation.copy(mesh.userData.rotFinal);
      mesh.scale.set(1, 1, 1);
    }
  }

  return {
    grupo,
    poeira,
    fonte,
    material: branco,
    palco: p,
    queda,
    pousar,
    update(t, dt) {
      poeira.update(t, dt);
    },
  };
}
