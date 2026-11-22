import * as THREE from 'three';
import { alturaAreia, linhaMar, GLSL_PRAIA } from './praia.js';
import { GLSL_RUIDO } from './util.js';

// Lâmina d'água que sobe na areia depois de cada onda: faixa colada no chão (d de -1,5 a 6 m),
// visível só até onde a onda alcança naquele instante. Borda engrossada com renda de espuma,
// reflexo do céu e brilho do sol; ao recuar fica mais fina e deixa trilhas de bolhas.
// Como fica um pouco acima da areia, cobre a base das letras e dos objetos na beira.
const D_MIN = -1.5;
const D_MAX = 6.0;
const Z_MIN = -320;
const Z_MAX = 150;

export function criarLamina({ qualidade, sol }) {
  const alta = qualidade === 'alta';
  const nd = alta ? 60 : 34;
  const nz = alta ? 560 : 300;
  const posicoes = new Float32Array((nd + 1) * (nz + 1) * 3);
  let k = 0;
  for (let j = 0; j <= nz; j++) {
    const z = Z_MIN + ((Z_MAX - Z_MIN) * j) / nz;
    const base = linhaMar(z);
    for (let i = 0; i <= nd; i++) {
      const x = base + D_MIN + ((D_MAX - D_MIN) * i) / nd;
      posicoes.set([x, Math.max(alturaAreia(x, z), 0) + 0.03, z], k * 3);
      k++;
    }
  }
  const indices = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nd; i++) {
      const a = j * (nd + 1) + i;
      indices.push(a, a + nd + 1, a + 1, a + 1, a + nd + 1, a + nd + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posicoes, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTempo: { value: 0 },
      uSol: { value: sol.clone() },
      uLuz: { value: 6.0 },
      uTinta: { value: new THREE.Color('#8fe8dc') },
      uCeu: { value: new THREE.Color('#9fd3ee') },
    },
  ]);

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    vertexShader: /* glsl */ `
      uniform float uTempo;
      varying vec3 vMundo;
      #include <fog_pars_vertex>
      ${GLSL_PRAIA}
      void main() {
        vec3 p = position;
        float d = p.x - linhaMar(p.z);
        float a = alcanceOnda(p.z, uTempo);
        // engrossa na frente da lâmina
        p.y += 0.035 * exp(-pow((d - a + 0.15) / 0.3, 2.0));
        vec4 mundo = modelMatrix * vec4(p, 1.0);
        vMundo = mundo.xyz;
        vec4 mvPosition = viewMatrix * mundo;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTempo;
      uniform vec3 uSol;
      uniform float uLuz;
      uniform vec3 uTinta;
      uniform vec3 uCeu;
      varying vec3 vMundo;
      #include <common>
      #include <fog_pars_fragment>
      ${GLSL_RUIDO}
      ${GLSL_PRAIA}
      void main() {
        float d = vMundo.x - linhaMar(vMundo.z);
        float a = alcanceOnda(vMundo.z, uTempo);
        float subindo = step(alcanceOnda(vMundo.z, uTempo - 0.2), a);
        float cobre = 1.0 - smoothstep(a - 0.2, a + 0.03, d);
        cobre *= smoothstep(-1.4, -0.4, d); // no mar quem aparece é o Water
        if (cobre < 0.01) discard;
        float espessura = clamp((a - d) / 3.0, 0.0, 1.0);

        vec3 n = normalize(vec3(
          (ruido(vMundo.xz * 3.0 + uTempo * 0.6) - 0.5) * 0.12,
          1.0,
          (ruido(vMundo.zx * 3.0 - uTempo * 0.5) - 0.5) * 0.12));
        vec3 v = normalize(cameraPosition - vMundo);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 r = reflect(-v, n);
        float brilho = pow(max(dot(r, normalize(uSol)), 0.0), 140.0);

        vec3 cor = mix(uTinta * uLuz * 0.6, uCeu * uLuz * 0.9, 0.15 + 0.5 * fresnel);
        cor += vec3(1.0) * uLuz * 1.1 * brilho;
        float alfa = cobre * (0.1 + 0.24 * espessura + 0.22 * fresnel) * mix(0.7, 1.0, subindo);

        // renda de espuma na borda que avança e bolhas que ficam quando recua
        float renda = smoothstep(0.35, 0.72, ruido(vMundo.xz * vec2(1.8, 1.0) + uTempo * 0.3));
        float borda = (1.0 - smoothstep(0.0, mix(0.22, 0.45, subindo), abs(d - a + 0.12))) * renda;
        float bolhas = smoothstep(0.62, 0.85, ruido(vMundo.xz * vec2(3.4, 1.9) + 7.0)) * (1.0 - espessura) * (1.0 - subindo) * 0.6;
        float espuma = clamp(max(borda, bolhas), 0.0, 1.0) * cobre;
        cor = mix(cor, vec3(1.0) * uLuz * 1.15, espuma);
        alfa = max(alfa, espuma * 0.92);

        gl_FragColor = vec4(cor, alfa);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return {
    mesh,
    update(t) {
      uniforms.uTempo.value = t;
    },
  };
}
