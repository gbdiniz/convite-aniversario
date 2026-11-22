import * as THREE from 'three';
import { alturaAreia, GLSL_PRAIA } from './praia.js';
import { GLSL_RUIDO } from './util.js';

// Areia: malha mais densa perto da câmera (centro em x=0, z=12) e esparsa ao longe.
export function criarAreia({ qualidade }) {
  const nx = qualidade === 'alta' ? 150 : 100;
  const nz = qualidade === 'alta' ? 260 : 170;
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

  const uniforms = {
    uTempo: { value: 0 },
    uAreiaA: { value: new THREE.Color('#f3dcae') },
    uAreiaB: { value: new THREE.Color('#e4c592') },
    uAguaRasa: { value: new THREE.Color('#9eeee2') },
  };

  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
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
        uniform vec3 uAguaRasa;
        ${GLSL_RUIDO}
        ${GLSL_PRAIA}`,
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
        float molhada = 1.0 - smoothstep(alcance, alcance + 4.0, dMar);
        areia = mix(areia, areia * vec3(0.6, 0.57, 0.53), molhada * 0.85);
        float lamina = 1.0 - smoothstep(alcance - 0.35, alcance, dMar);
        areia = mix(areia, uAguaRasa, lamina * 0.42);
        float borda = 1.0 - smoothstep(0.0, 0.5, abs(dMar - alcance + 0.18));
        float renda = smoothstep(0.35, 0.7, ruido(vMundo.xz * vec2(1.6, 0.9) + uTempo * 0.25));
        areia = mix(areia, vec3(1.0), borda * renda * 0.92);
        diffuseColor.rgb = areia;
        float brilhoMolhado = max(molhada * 0.55, lamina);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.25, brilhoMolhado);`,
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
