import * as THREE from 'three';
import { rng } from './util.js';

// Churrasqueira com brasa piscando, espetos e fumaça subindo com o vento do mar.
export function criarChurrasqueira({ posicao, qualidade }) {
  const grupo = new THREE.Group();
  grupo.position.copy(posicao);
  grupo.rotation.y = 0.5;

  const metal = new THREE.MeshStandardMaterial({ color: '#2f3337', roughness: 0.55, metalness: 0.6, flatShading: true });
  const caixa = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 0.55), metal);
  caixa.position.y = 0.92;
  grupo.add(caixa);
  for (const [x, z] of [[-0.62, -0.22], [0.62, -0.22], [-0.62, 0.22], [0.62, 0.22]]) {
    const perna = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.05), metal);
    perna.position.set(x, 0.39, z);
    grupo.add(perna);
  }

  // Brasa: instâncias pequenas com emissivo pulsando
  const aleatorio = rng(11);
  const brasaMat = new THREE.MeshStandardMaterial({ color: '#3a1208', emissive: '#ff5a1a', emissiveIntensity: 2.5, roughness: 1 });
  const brasas = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), brasaMat, 46);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 46; i++) {
    m4.makeRotationFromEuler(new THREE.Euler(aleatorio() * 3, aleatorio() * 3, 0));
    m4.setPosition((aleatorio() - 0.5) * 1.25, 1.09 + aleatorio() * 0.03, (aleatorio() - 0.5) * 0.42);
    brasas.setMatrixAt(i, m4);
  }
  grupo.add(brasas);

  // Grelha e espetos com carne
  const grelhaMat = new THREE.MeshStandardMaterial({ color: '#777', metalness: 0.8, roughness: 0.4 });
  for (let i = 0; i < 4; i++) {
    const espeto = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.75, 4), grelhaMat);
    espeto.rotation.x = Math.PI / 2;
    espeto.position.set(-0.48 + i * 0.32, 1.17, 0);
    grupo.add(espeto);
    for (let k = 0; k < 3; k++) {
      const carne = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.1, 0.13),
        new THREE.MeshStandardMaterial({ color: k === 1 ? '#8a3b22' : '#6e2c18', roughness: 0.7, flatShading: true }),
      );
      carne.position.set(-0.48 + i * 0.32, 1.17, -0.18 + k * 0.18);
      carne.rotation.y = aleatorio();
      carne.castShadow = true;
      grupo.add(carne);
    }
  }
  caixa.castShadow = true;

  // Luz quente da brasa (só no desktop)
  let luz = null;
  if (qualidade === 'alta') {
    luz = new THREE.PointLight('#ff7a2e', 3, 4, 2);
    luz.position.set(0, 1.4, 0);
    grupo.add(luz);
  }

  // Fumaça: pontos com shader próprio (cresce, sobe, deriva e some)
  const N = qualidade === 'alta' ? 70 : 40;
  const vida = 5.5;
  const sementes = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    sementes.set([aleatorio() * vida, (aleatorio() - 0.5) * 1.0, (aleatorio() - 0.5) * 0.35, aleatorio()], i * 4);
  }
  const fumacaGeo = new THREE.BufferGeometry();
  fumacaGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  fumacaGeo.setAttribute('aSemente', new THREE.BufferAttribute(sementes, 4));
  const fumacaMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTempo: { value: 0 },
      uVida: { value: vida },
      uEscala: { value: 260 },
      uVento: { value: new THREE.Vector3(0.55, 0, -0.25) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSemente;
      uniform float uTempo;
      uniform float uVida;
      uniform float uEscala;
      uniform vec3 uVento;
      varying float vAlfa;
      void main() {
        float idade = mod(uTempo + aSemente.x, uVida) / uVida;
        vec3 p = vec3(aSemente.y, 1.15, aSemente.z);
        p.y += idade * 3.6;
        p += uVento * idade * idade * 4.0;
        p.x += sin(uTempo * 1.3 + aSemente.w * 6.28) * 0.15 * idade;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.25 + idade * 1.6) * uEscala / -mv.z;
        vAlfa = smoothstep(0.0, 0.12, idade) * (1.0 - idade) * 0.55;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlfa;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.05, d) * vAlfa;
        gl_FragColor = vec4(vec3(0.8, 0.8, 0.82), a);
      }
    `,
  });
  const fumaca = new THREE.Points(fumacaGeo, fumacaMat);
  fumaca.frustumCulled = false;
  grupo.add(fumaca);

  return {
    grupo,
    setAlturaTela(alturaPx) {
      // tamanho dos pontos proporcional à altura do canvas
      fumacaMat.uniforms.uEscala.value = alturaPx * 0.55;
    },
    update(t) {
      fumacaMat.uniforms.uTempo.value = t;
      const pulso = 2.2 + Math.sin(t * 7.0) * 0.35 + Math.sin(t * 13.3) * 0.25;
      brasaMat.emissiveIntensity = pulso;
      if (luz) luz.intensity = 2.5 + Math.sin(t * 9.0) * 0.6;
    },
  };
}
