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

        float fase = dMar * 0.32 - time * 1.1 + sin(worldPosition.z * 0.05) * 0.6;
        float crista = smoothstep(0.9, 1.0, sin(fase));
        float quebra = smoothstep(0.3, 0.75, ruido(worldPosition.xz * vec2(0.45, 0.22) + time * 0.15));
        float zona = smoothstep(-40.0, -12.0, dMar);
        float espuma = crista * quebra * zona;
        float beira = smoothstep(-6.0, -0.3, dMar);
        float renda = smoothstep(0.4, 0.8, ruido(worldPosition.xz * vec2(1.1, 0.6) - time * 0.3));
        espuma = max(espuma, beira * renda * 0.9) * (1.0 - step(0.5, dMar));
        outgoingLight = mix(outgoingLight, uEspuma * uLuz * 1.25, espuma * 0.9);
        gl_FragColor = vec4( outgoingLight, alpha );`,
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
