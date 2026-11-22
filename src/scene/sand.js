import * as THREE from 'three';
import { alturaAreia, GLSL_PRAIA } from './praia.js';
import { GLSL_RUIDO } from './util.js';

// Areia: malha mais densa perto da câmera (centro em x=0, z=12) e esparsa ao longe.
// Shader: cores quentes com variação, areia molhada brilhante, relevo real (normal map da
// "Sand 03" do Poly Haven, CC0) em coordenadas de mundo, ondulações de vento na areia seca
// e, embaixo d'água, tom turquesa pela profundidade e cáusticas.
export function criarAreia({ qualidade, relevo }) {
  const alta = qualidade === 'alta';
  const nx = alta ? 170 : 110;
  const nz = alta ? 300 : 190;
  const geo = new THREE.PlaneGeometry(1, 1, nx, nz);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const s = pos.getX(i) * 2; // -1..1
    const t = pos.getY(i) * 2; // -1..1
    const x = Math.sign(s) * Math.abs(s) ** 1.8 * (s < 0 ? 70 : 360);
    const z = 12 - Math.sign(t) * Math.abs(t) ** 2 * (t > 0 ? 2500 : 300);
    pos.setXYZ(i, x, alturaAreia(x, z), z);
  }
  geo.computeVertexNormals();

  relevo.wrapS = relevo.wrapT = THREE.RepeatWrapping;
  relevo.anisotropy = 8;

  const uniforms = {
    uTempo: { value: 0 },
    uAreiaA: { value: new THREE.Color('#f3dcae') },
    uAreiaB: { value: new THREE.Color('#e4c592') },
    uFundo: { value: new THREE.Color('#5fc9bd') },
    uRelevo: { value: relevo },
  };

  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (alta) shader.defines = { ...shader.defines, CAUSTICAS: '' };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;');

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMundo;
        uniform float uTempo;
        uniform vec3 uAreiaA;
        uniform vec3 uAreiaB;
        uniform vec3 uFundo;
        uniform sampler2D uRelevo;
        ${GLSL_RUIDO}
        ${GLSL_PRAIA}
        // redes de luz no fundo raso (cáusticas): pontos que se deformam e somam
        float causticas(vec2 p, float t) {
          vec2 q = p * 0.9;
          float c = 0.0;
          for (int i = 0; i < 3; i++) {
            q += vec2(sin(q.y * 1.7 + t * 0.9), cos(q.x * 1.5 - t * 0.8)) * 0.55;
            c += abs(sin(q.x + q.y));
          }
          return pow(1.0 - c / 3.0, 5.0);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float dMar = vMundo.x - linhaMar(vMundo.z);
        float nA = fbm(vMundo.xz * 0.08);
        float grao = ruido(vMundo.xz * 9.0);
        vec3 areia = mix(uAreiaA, uAreiaB, smoothstep(0.3, 0.75, nA));
        areia *= 0.93 + 0.1 * grao;
        float alcance = alcanceOnda(vMundo.z, uTempo);
        // molhada: escura e brilhante; mais ainda logo atrás de onde a lâmina chegou
        float molhada = 1.0 - smoothstep(alcance, alcance + 4.0, dMar);
        float recem = 1.0 - smoothstep(alcance, alcance + 0.9, dMar);
        areia = mix(areia, areia * vec3(0.6, 0.57, 0.53), molhada * 0.85);
        // embaixo d'água: tom do fundo raso pela profundidade e cáusticas
        float fundo = 1.0 - smoothstep(-12.0, -0.2, dMar);
        areia = mix(areia, uFundo * 0.55, fundo * 0.65);
        #ifdef CAUSTICAS
          float c = causticas(vMundo.xz * 0.8, uTempo) * smoothstep(0.2, -1.0, dMar) * (1.0 - smoothstep(-12.0, -6.0, dMar));
          areia += vec3(0.75, 0.95, 0.9) * c * 0.55;
        #endif
        diffuseColor.rgb = areia;
        float brilhoMolhado = max(molhada * 0.5, recem * 0.85);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.22, brilhoMolhado);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // relevo em coordenadas de mundo (uma repetição a cada 2 m), mais fraco ao longe
          float dist = length(cameraPosition - vMundo);
          float perto = 1.0 - smoothstep(18.0, 60.0, dist);
          vec3 ts = texture2D(uRelevo, vMundo.xz * 0.5).xyz * 2.0 - 1.0;
          float forca = mix(0.55, 0.25, molhada) * perto;
          vec3 desvio = vec3(ts.x, 0.0, ts.y) * forca;
          // ondulações do vento na areia seca (cristas perpendiculares ao vento do mar)
          float seca = smoothstep(5.0, 9.0, dMar);
          vec2 vento = normalize(vec2(0.85, 0.53));
          float fase = dot(vMundo.xz, vento) * 6.2831 / 0.42 + fbm(vMundo.xz * 0.35) * 7.0;
          desvio.xz += vento * cos(fase) * 0.35 * seca * (1.0 - smoothstep(6.0, 20.0, dist));
          normal = normalize(normal + (viewMatrix * vec4(desvio, 0.0)).xyz);
        }`,
      );
  };

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;

  return {
    mesh,
    update(t) {
      uniforms.uTempo.value = t;
    },
  };
}
