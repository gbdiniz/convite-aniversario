import * as THREE from 'three';
import { alturaAreia, linhaMar } from './praia.js';
import { malha } from './modelos.js';
import { CAMADA_ORLA } from './props.js';
import { rng } from './util.js';

// Coqueiros do "Lowpoly Palm Trees" (lucasctnh, CC BY 4.0), três modelos repetidos com tamanho e
// giro variados. Uma InstancedMesh por modelo; o balanço do vento é feito no vertex shader, mais
// forte quanto mais alto o vértice, com fase diferente para cada coqueiro.

// Em volta do quiosque (mesmos lugares de antes) e uma fileira ao longo da orla
const PERTO = [
  [21, -15], [11, -17.5], [23.5, -1], [26, -9], [4, -21], [18.5, 6], [30, 4], [14, -30], [32, -20], [8, -40],
];

export function criarCoqueiros({ modelos }) {
  const aleatorio = rng(42);
  const grupo = new THREE.Group();
  const lugares = PERTO.map(([x, z]) => ({ x, z }));
  for (let z = -55; z > -420; z -= 14 + aleatorio() * 18) {
    lugares.push({ x: linhaMar(z) + 24 + aleatorio() * 22, z });
  }
  for (let z = 60; z < 140; z += 18 + aleatorio() * 14) {
    lugares.push({ x: linhaMar(z) + 26 + aleatorio() * 18, z });
  }

  const tempo = { value: 0 };
  const variantes = ['coqueiro_g', 'coqueiro_m', 'coqueiro_p'].map((nome) => {
    const fonte = malha(modelos, nome);
    const material = fonte.material.clone();
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTempo = tempo;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTempo;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 base = instanceMatrix[3].xyz;
          #else
            vec3 base = modelMatrix[3].xyz;
          #endif
          float fase = base.x * 0.37 + base.z * 0.23;
          float alto = pow(max(position.y, 0.0) / 8.0, 2.0);
          transformed.x += sin(uTempo * 0.9 + fase) * 0.22 * alto;
          transformed.z += cos(uTempo * 0.7 + fase * 1.3) * 0.14 * alto;`,
        );
    };
    const im = new THREE.InstancedMesh(fonte.geometry, material, lugares.length);
    im.count = 0;
    im.castShadow = true;
    im.receiveShadow = true;
    im.layers.set(CAMADA_ORLA);
    grupo.add(im);
    return im;
  });

  const dummy = new THREE.Object3D();
  lugares.forEach((p, i) => {
    const im = variantes[i % variantes.length];
    dummy.position.set(p.x, alturaAreia(p.x, p.z) - 0.15, p.z);
    dummy.rotation.set(0, aleatorio() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.85 + aleatorio() * 0.3);
    dummy.updateMatrix();
    im.setMatrixAt(im.count++, dummy.matrix);
  });
  for (const im of variantes) {
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }

  return {
    grupo,
    update(t) {
      tempo.value = t;
    },
  };
}
