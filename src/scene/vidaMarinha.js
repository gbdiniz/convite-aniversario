import * as THREE from 'three';
import { linhaMar } from './praia.js';
import { malha } from './modelos.js';
import { CAMADA_ORLA } from './props.js';

// Golfinhos (Quaternius, CC0) pulando de tempos em tempos e veleiros (Quaternius, CC0)
// derivando no horizonte. Os golfinhos ficam numa área visível da vista das letras.

function criarRespingos(qtd = 260) {
  const pos = new Float32Array(qtd * 3);
  const vida = new Float32Array(qtd);
  const vel = new Float32Array(qtd * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aVida', new THREE.BufferAttribute(vida, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uEscala: { value: 400 } },
    vertexShader: /* glsl */ `
      attribute float aVida;
      uniform float uEscala;
      varying float vVida;
      void main() {
        vVida = aVida;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.12 + (1.0 - aVida) * 0.12) * uEscala / -mv.z;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vVida;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.15, d) * vVida;
        if (a < 0.02) discard;
        gl_FragColor = vec4(1.0, 1.0, 1.0, a);
      }
    `,
  });
  const pontos = new THREE.Points(geo, material);
  pontos.frustumCulled = false;
  pontos.layers.set(CAMADA_ORLA);
  let proximo = 0;
  return {
    pontos,
    setAlturaTela(px) {
      material.uniforms.uEscala.value = px * 0.5;
    },
    explodir(c, dir, forca = 1, n = 36) {
      for (let k = 0; k < n; k++) {
        const i = proximo;
        proximo = (proximo + 1) % qtd;
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.5;
        pos.set([c.x + Math.cos(ang) * r, 0.05, c.z + Math.sin(ang) * r], i * 3);
        const v = (1 + Math.random() * 2.5) * forca;
        vel.set([Math.cos(ang) * v * 0.7 + dir.x * 1.5, (2 + Math.random() * 3) * forca, Math.sin(ang) * v * 0.7 + dir.z * 1.5], i * 3);
        vida[i] = 1;
      }
    },
    update(dt) {
      for (let i = 0; i < qtd; i++) {
        if (vida[i] <= 0) continue;
        vida[i] = Math.max(0, vida[i] - dt * 1.1);
        vel[i * 3 + 1] -= 9.8 * dt;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] = Math.max(0, pos[i * 3 + 1] + vel[i * 3 + 1] * dt);
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (pos[i * 3 + 1] === 0) vida[i] = Math.min(vida[i], 0.2);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aVida.needsUpdate = true;
    },
  };
}

export function criarVidaMarinha({ modelos, palco }) {
  const grupo = new THREE.Group();
  const respingos = criarRespingos();
  grupo.add(respingos.pontos);

  // ---------- golfinhos ----------
  const fonteGolfinho = malha(modelos, 'golfinho');
  const golfinhos = [0, 1, 2].map(() => {
    const g = fonteGolfinho.clone();
    g.scale.setScalar(1.3);
    g.rotation.order = 'YZX';
    g.visible = false;
    g.layers.set(CAMADA_ORLA);
    grupo.add(g);
    return g;
  });
  const DURACAO = 1.35;
  const COMPRIMENTO = 8.5;
  const ALTURA = 2.8;
  let salto = null;
  // ?golfinhos: saltos frequentes, para revisar a animação
  const frequente = new URLSearchParams(location.search).has('golfinhos');
  let proximoSalto = frequente ? 1 : 3 + Math.random() * 4;

  function novoSalto(t) {
    const z0 = palco.z - 25 + Math.random() * 45;
    const x0 = linhaMar(z0) - (28 + Math.random() * 30);
    const sentido = Math.random() < 0.5 ? 1 : -1;
    const dir = new THREE.Vector3(0.25 * (Math.random() - 0.5), 0, sentido).normalize();
    salto = {
      inicio: t,
      membros: golfinhos.map((g, i) => ({
        g,
        atraso: i * 0.28,
        origem: new THREE.Vector3(x0 + (i - 1) * 2.6, 0, z0 - dir.z * i * 2.5),
        saiu: false,
        entrou: false,
      })),
      dir,
    };
  }

  function atualizarGolfinhos(t) {
    if (!salto) {
      if (t > proximoSalto) novoSalto(t);
      return;
    }
    let ativos = 0;
    for (const m of salto.membros) {
      const u = (t - salto.inicio - m.atraso) / DURACAO;
      if (u < 0 || u > 1) {
        m.g.visible = false;
        if (u < 0) ativos++;
        continue;
      }
      ativos++;
      m.g.visible = true;
      const y = -0.7 + Math.sin(Math.PI * u) * ALTURA;
      const p = m.origem.clone().addScaledVector(salto.dir, u * COMPRIMENTO);
      m.g.position.set(p.x, y, p.z);
      const inclinacao = Math.atan2(Math.PI * ALTURA * Math.cos(Math.PI * u), COMPRIMENTO);
      m.g.rotation.set(0, Math.atan2(-salto.dir.z, salto.dir.x), inclinacao);
      if (!m.saiu && u > 0.12) {
        m.saiu = true;
        respingos.explodir(m.origem.clone().addScaledVector(salto.dir, 0.9), salto.dir, 0.8);
      }
      if (!m.entrou && u > 0.86) {
        m.entrou = true;
        respingos.explodir(m.origem.clone().addScaledVector(salto.dir, COMPRIMENTO * 0.95), salto.dir, 1.1, 48);
      }
    }
    if (!ativos) {
      salto = null;
      proximoSalto = t + (frequente ? 1 : 7 + Math.random() * 9);
    }
  }

  // ---------- veleiros ----------
  const fonteVeleiro = malha(modelos, 'veleiro');
  const veleiros = [
    { x: -380, z: 20, vel: 0.9, fase: 0, escala: 1.25 },
    { x: -620, z: 120, vel: -0.6, fase: 2.1, escala: 1.4 },
  ].map((cfg) => {
    const b = fonteVeleiro.clone();
    b.scale.setScalar(cfg.escala);
    b.rotation.y = cfg.vel > 0 ? 0 : Math.PI;
    grupo.add(b);
    return { b, ...cfg };
  });

  let ultimo = 0;
  return {
    grupo,
    setAlturaTela: respingos.setAlturaTela,
    update(t) {
      const dt = Math.min(0.1, t - ultimo);
      ultimo = t;
      atualizarGolfinhos(t);
      respingos.update(dt);
      for (const v of veleiros) {
        const z = ((((v.z + v.vel * t + 300) % 600) + 600) % 600) - 300;
        v.b.position.set(linhaMar(z) + v.x, -0.15 + Math.sin(t * 0.9 + v.fase) * 0.15, z);
        v.b.rotation.x = Math.sin(t * 0.8 + v.fase) * 0.04;
        v.b.rotation.z = Math.sin(t * 0.6 + v.fase + 1) * 0.05;
      }
    },
  };
}
