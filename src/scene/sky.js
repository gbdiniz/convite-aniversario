import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { rng, texturaCanvas } from './util.js';

// Céu físico de meio-dia. O sol fica à frente e à esquerda, sobre o mar, para o brilho na água.
export function criarCeu({ elevacao = 62, azimute = 205 } = {}) {
  const sky = new Sky();
  sky.scale.setScalar(10000);
  const u = sky.material.uniforms;
  u.turbidity.value = 2.4;
  u.rayleigh.value = 1.2;
  u.mieCoefficient.value = 0.004;
  u.mieDirectionalG.value = 0.85;
  u.cloudCoverage.value = 0.3;
  u.cloudDensity.value = 0.5;
  u.cloudScale.value = 0.00025;
  u.cloudSpeed.value = 0.0002;
  u.cloudElevation.value = 0.45;

  const sol = new THREE.Vector3().setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(90 - elevacao),
    THREE.MathUtils.degToRad(azimute),
  );
  u.sunPosition.value.copy(sol);

  return {
    sky,
    sol,
    update(t) {
      u.time.value = t;
    },
  };
}

// Nuvens em sprites para a câmera atravessar no começo da intro.
export function criarNuvens({ quantidade = 46 } = {}) {
  const aleatorio = rng(19);
  const textura = texturaCanvas(256, 256, (ctx, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = w * (0.22 + aleatorio() * 0.56);
      const y = h * (0.35 + aleatorio() * 0.35);
      const r = w * (0.1 + aleatorio() * 0.16);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const grupo = new THREE.Group();
  const materiais = [];
  for (let i = 0; i < quantidade; i++) {
    const material = new THREE.SpriteMaterial({
      map: textura,
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false, // a exposição baixa do renderer deixaria o branco cinza
      opacity: 0.95,
      color: new THREE.Color().setHSL(0.58, 0.3, 0.9 + aleatorio() * 0.08),
    });
    materiais.push(material);
    const s = new THREE.Sprite(material);
    // Camada de nuvens abaixo do ponto de partida da intro: a câmera começa acima dela
    // e a atravessa no mergulho (veja intro.js).
    let x;
    let y;
    let z;
    do {
      x = -440 + aleatorio() * 640;
      y = 130 + aleatorio() * 60;
      z = -540 + aleatorio() * 840;
    } while (Math.hypot(x + 160, y - 250, z - 200) < 110);
    s.position.set(x, y, z);
    const escala = 60 + aleatorio() * 110;
    s.scale.set(escala * 1.7, escala, 1);
    grupo.add(s);
  }

  return {
    grupo,
    opacidade(valor) {
      for (const m of materiais) m.opacity = 0.95 * valor;
      grupo.visible = valor > 0.001;
    },
  };
}
