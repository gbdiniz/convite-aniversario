import * as THREE from 'three';
import { linhaMar, GLSL_PRAIA } from './praia.js';
import { GLSL_RUIDO } from './util.js';

// Ondas com volume na arrebentação: uma faixa de malha paralela à praia (d = distância da
// linha do mar, negativa no mar). No vertex shader cada crista viaja até a praia, cresce,
// curva a ponta para frente e desaba; a cor tem corpo turquesa translúcido, reflexo do céu
// e espuma no topo quando quebra. Onde não há onda a faixa fica transparente (vê-se o Water).
const D_MIN = -46;
const D_MAX = 0.5;
const Z_MIN = -320;
const Z_MAX = 150;

export function criarOndas({ qualidade, sol }) {
  const alta = qualidade === 'alta';
  const nd = alta ? 92 : 56;
  const nz = alta ? 320 : 170;
  const posicoes = new Float32Array((nd + 1) * (nz + 1) * 3);
  const ds = new Float32Array((nd + 1) * (nz + 1));
  let k = 0;
  for (let j = 0; j <= nz; j++) {
    const z = Z_MIN + ((Z_MAX - Z_MIN) * j) / nz;
    const base = linhaMar(z);
    for (let i = 0; i <= nd; i++) {
      // mais resolução perto da praia, onde as ondas quebram
      const u = i / nd;
      const d = D_MIN + (D_MAX - D_MIN) * (1 - (1 - u) ** 1.6);
      posicoes.set([base + d, 0, z], k * 3);
      ds[k] = d;
      k++;
    }
  }
  const indices = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nd; i++) {
      const a = j * (nd + 1) + i;
      const b = a + 1;
      const c = a + nd + 1;
      const e = c + 1;
      indices.push(a, c, b, b, c, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posicoes, 3));
  geo.setAttribute('aD', new THREE.BufferAttribute(ds, 1));
  geo.setIndex(indices);
  geo.computeBoundingSphere();

  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTempo: { value: 0 },
      uSol: { value: sol.clone() },
      uLuz: { value: 6.0 },
      uCorOnda: { value: new THREE.Color('#0b8e8c') },
      uCorClara: { value: new THREE.Color('#7ff0e0') },
      uCeu: { value: new THREE.Color('#a9d6ee') },
    },
  ]);

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    fog: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aD;
      uniform float uTempo;
      varying vec3 vMundo;
      varying float vD;
      varying float vAltura;
      varying float vEspuma;
      #include <fog_pars_vertex>
      ${GLSL_PRAIA}

      // Uma crista: dc = onde ela está (distância da linha do mar), A = altura
      float crista(float d, float dc, float A, float quebra) {
        float x = d - dc;
        float costas = exp(-pow(x / 3.0, 2.0));                // lado do mar, suave
        float frente = exp(-pow(x / mix(1.1, 0.55, quebra), 2.0)); // lado da praia, íngreme
        return A * (x < 0.0 ? costas : frente);
      }

      void main() {
        vec3 p = position;
        float s = cicloOnda(p.z, uTempo);
        float altura = 0.0;
        float espuma = 0.0;
        float avanco = 0.0;
        // três cristas por ciclo: a principal (que vira a lâmina na areia) e duas menores que
        // quebram longe e somem; assim sempre há uma ou duas linhas de onda à vista
        for (int i = 0; i < 3; i++) {
          float sp = fract(s + 0.35 + float(i) / 3.0);
          if (sp > 0.6) continue;
          float dc = mix(-44.0, -1.0, sp / 0.6);
          float principal = i == 0 ? 1.0 : 0.0;
          float pontoQuebra = mix(-11.0, -4.0, principal);
          float quebra = smoothstep(pontoQuebra - 6.0, pontoQuebra, dc);
          float A = (0.14 + mix(0.45, 0.85, principal) * smoothstep(-40.0, pontoQuebra - 2.0, dc));
          A *= 1.0 - 0.9 * smoothstep(pontoQuebra, pontoQuebra + mix(5.0, 2.8, principal), dc);
          A *= smoothstep(0.0, 0.07, sp) * mix(i == 1 ? 0.75 : 0.6, 1.0, principal);
          float h = crista(aD, dc, A, quebra);
          altura += h;
          float topoRel = h / max(A, 0.001);
          // ponta curvando para a praia quando quebra
          avanco += quebra * mix(0.45, 0.8, principal) * pow(topoRel, 3.0);
          // espuma: carneirinho no topo quando empina e muita espuma na quebra
          float empina = smoothstep(0.55, 0.85, A) * smoothstep(0.75, 0.98, topoRel) * 0.6;
          float rebenta = quebra * smoothstep(0.35, 0.9, topoRel);
          float rastro = smoothstep(pontoQuebra, pontoQuebra + 2.0, dc) * step(dc - 3.0, aD) * step(aD, dc + 0.8) * 0.9;
          espuma = max(espuma, max(max(empina, rebenta), rastro));
        }
        // some nas bordas da faixa
        float borda = smoothstep(${D_MIN.toFixed(1)}, ${(D_MIN + 6).toFixed(1)}, aD) * (1.0 - smoothstep(-0.4, ${D_MAX.toFixed(1)}, aD));
        borda *= smoothstep(${Z_MIN.toFixed(1)}, ${(Z_MIN + 40).toFixed(1)}, p.z) * (1.0 - smoothstep(${(Z_MAX - 40).toFixed(1)}, ${Z_MAX.toFixed(1)}, p.z));
        altura *= borda;
        p.y += 0.03 + altura;
        p.x += avanco * borda;
        vD = aD;
        vAltura = altura;
        vEspuma = espuma * borda;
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
      uniform vec3 uCorOnda;
      uniform vec3 uCorClara;
      uniform vec3 uCeu;
      varying vec3 vMundo;
      varying float vD;
      varying float vAltura;
      varying float vEspuma;
      #include <common>
      #include <fog_pars_fragment>
      ${GLSL_RUIDO}

      void main() {
        if (vAltura < 0.012) discard;
        // normal facetada a partir das derivadas da posição (visual low-poly)
        vec3 n = normalize(cross(dFdx(vMundo), dFdy(vMundo)));
        if (n.y < 0.0) n = -n;
        vec3 v = normalize(cameraPosition - vMundo);
        float luzSol = max(dot(n, normalize(uSol)), 0.0);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        float topo = smoothstep(0.15, 0.7, vAltura);

        // face da onda mais escura e saturada que o mar (que reflete o céu); ponta translúcida clara
        vec3 cor = uCorOnda * uLuz * (0.22 + 0.4 * luzSol);
        cor += uCorClara * uLuz * topo * 0.55;
        cor = mix(cor, uCeu * uLuz, fresnel * 0.35);
        float renda = smoothstep(0.35, 0.75, ruido(vMundo.xz * vec2(1.3, 0.7) + uTempo * 0.4));
        float espuma = clamp(vEspuma * (0.55 + 0.45 * renda), 0.0, 1.0);
        cor = mix(cor, vec3(1.0) * uLuz * 1.2, espuma);

        float alfa = smoothstep(0.012, 0.1, vAltura) * (0.82 + 0.18 * fresnel);
        alfa = max(alfa, espuma * 0.95);
        gl_FragColor = vec4(cor, alfa);
        #ifdef DEPURAR
          gl_FragColor = vec4(uLuz * vec3(1.0, 0.0, 0.0) * (0.3 + 0.7 * luzSol), 1.0);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  if (new URLSearchParams(location.search).has('debugondas')) material.defines = { DEPURAR: '' };
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;

  return {
    mesh,
    update(t) {
      uniforms.uTempo.value = t;
    },
  };
}
