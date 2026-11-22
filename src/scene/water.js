import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { GLSL_PRAIA } from './praia.js';
import { GLSL_RUIDO } from './util.js';

// Mar: Water do three (reflexo + normais animadas) com água rasa turquesa e espuma
// injetadas no shader, seguindo a mesma linha do mar da areia.
export function criarMar({ qualidade, sol, normais, fog }) {
  const resolucao = qualidade === 'alta' ? 512 : 256;
  // O mar termina pouco depois da linha da praia (a terra cobre o resto)
  const geo = new THREE.PlaneGeometry(12000, 14000);
  geo.translate(-6000 + 25, 0, 0);
  const water = new Water(geo, {
    textureWidth: resolucao,
    textureHeight: resolucao,
    waterNormals: normais,
    sunDirection: sol.clone(),
    sunColor: 0xffffff,
    waterColor: 0x0d6c78,
    distortionScale: 2.2,
    fog,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0;
  water.material.transparent = true; // a beira deixa ver a areia submersa
  water.renderOrder = 1;

  const u = water.material.uniforms;
  u.size.value = 1.6;
  u.uRaso = { value: new THREE.Color('#3fd0c4') };
  u.uEspuma = { value: new THREE.Color('#ffffff') };
  // O reflexo do céu tem radiância alta (exposição baixa no renderer); as cores injetadas
  // precisam da mesma escala para não escurecerem a água.
  u.uLuz = { value: 6.0 };

  water.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'uniform vec3 waterColor;',
        `uniform vec3 waterColor;
        uniform vec3 uRaso;
        uniform vec3 uEspuma;
        uniform float uLuz;
        ${GLSL_RUIDO}
        ${GLSL_PRAIA}`,
      )
      .replace(
        'gl_FragColor = vec4( outgoingLight, alpha );',
        `float dMar = worldPosition.x - linhaMar(worldPosition.z);
        float raso = pow(smoothstep(-90.0, -0.5, dMar), 1.6);
        vec3 corRasa = uRaso * uLuz * (0.55 + 0.45 * theta);
        outgoingLight = mix(outgoingLight, corRasa, raso * 0.9 * (1.0 - reflectance * 0.5));

        // espuma branca espalhada logo depois que a onda quebra (mesmo ciclo das ondas 3D)
        float s = cicloOnda(worldPosition.z, time);
        float depois = smoothstep(0.08, 0.2, s) * (1.0 - smoothstep(0.42, 0.6, s));
        float beira = smoothstep(-7.0, -0.6, dMar);
        float renda = smoothstep(0.42, 0.8, ruido(worldPosition.xz * vec2(1.1, 0.6) - time * 0.3));
        float fundoEspuma = smoothstep(0.55, 0.85, ruido(worldPosition.xz * vec2(0.35, 0.18) + time * 0.05)) * smoothstep(-30.0, -10.0, dMar) * 0.35;
        float espuma = max(beira * renda * (0.35 + 0.65 * depois), fundoEspuma * renda) * (1.0 - step(0.5, dMar));
        outgoingLight = mix(outgoingLight, uEspuma * uLuz * 1.2, espuma * 0.85);

        // perto da praia a água fica transparente (vê-se a areia e as cáusticas),
        // menos onde o reflexo é forte, como na água de verdade
        float transparencia = smoothstep(-9.0, -0.6, dMar) * (1.0 - espuma);
        float alfaMar = mix(1.0, 0.22, transparencia * (1.0 - reflectance * 0.65));
        gl_FragColor = vec4( outgoingLight, alpha * alfaMar );`,
      );
  };

  const ajuste = new URLSearchParams(location.search);
  if (ajuste.get('luzmar')) u.uLuz.value = Number(ajuste.get('luzmar'));

  return {
    mesh: water,
    update(t) {
      u.time.value = t;
    },
  };
}
