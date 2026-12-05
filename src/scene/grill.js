import * as THREE from 'three';
import { rng } from './util.js';

// Efeitos da churrasqueira do modelo (blender/quiosque.py): fumaça subindo com o vento do mar,
// luz quente e brasa piscando. A geometria vem do GLB; aqui só o que se mexe.
export function criarChurrasqueira({ ancora, materialBrasa, qualidade }) {
  const grupo = new THREE.Group();
  ancora.getWorldPosition(grupo.position);
  grupo.quaternion.copy(ancora.getWorldQuaternion(new THREE.Quaternion()));
  const aleatorio = rng(11);

  // Luz quente da brasa (só no desktop)
  let luz = null;
  if (qualidade === 'alta') {
    luz = new THREE.PointLight('#ff7a2e', 3, 4, 2);
    luz.position.set(0, 1.25, 0);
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
      if (materialBrasa) materialBrasa.emissiveIntensity = 2.6 + Math.sin(t * 7.0) * 0.45 + Math.sin(t * 13.3) * 0.3;
      if (luz) luz.intensity = 2.5 + Math.sin(t * 9.0) * 0.6;
    },
  };
}
