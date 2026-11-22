// Geografia da praia, compartilhada entre JS (posicionar objetos) e GLSL (espuma, areia molhada).
// Eixos: o mar fica em x negativo, a areia em x positivo; a praia corre ao longo de z.
import { fbm, smoothstep } from './util.js';

export const LINHA_MAR_X = -10;

export function linhaMar(z) {
  return LINHA_MAR_X + Math.sin(z * 0.012) * 4 + Math.sin(z * 0.031 + 1.3) * 1.2;
}

// Altura da areia em (x, z). Abaixo de 0 fica sob a água.
export function alturaAreia(x, z) {
  const d = x - linhaMar(z);
  let y = d < 0 ? d * 0.09 : Math.min(d * 0.045, 1.6);
  y += smoothstep(22, 70, d) * fbm(x * 0.025, z * 0.025) * 2.6; // dunas da restinga
  y += (fbm(x * 0.07, z * 0.07) - 0.5) * 0.5 * smoothstep(5, 16, d); // montinhos da areia seca
  y += (fbm(x * 0.22, z * 0.22) - 0.5) * 0.14 * smoothstep(1, 8, d); // relevo miúdo
  return y;
}

// Ciclo das ondas: o mesmo relógio move a crista 3D (ondas.js), a lâmina na areia (lamina.js)
// e a espuma do mar (water.js). Em cada trecho da praia a fase muda um pouco com z.
export const GLSL_PRAIA = /* glsl */ `
  float linhaMar(float z) {
    return ${LINHA_MAR_X.toFixed(1)} + sin(z * 0.012) * 4.0 + sin(z * 0.031 + 1.3) * 1.2;
  }
  float faseOnda(float z, float t) {
    return t * 0.55 + z * 0.018 + sin(z * 0.07) * 0.8;
  }
  // Até onde a onda sobe na areia (em metros a partir da linha do mar)
  float alcanceOnda(float z, float t) {
    float onda = 0.5 + 0.5 * sin(faseOnda(z, t));
    return 0.4 + 3.8 * onda * onda;
  }
  // Posição no ciclo, 0..1: a lâmina sobe de 0 a 0,5 (máximo) e recua de 0,5 a 1
  float cicloOnda(float z, float t) {
    return fract((faseOnda(z, t) - 1.5707963) / 6.2831853 + 0.5);
  }
`;
