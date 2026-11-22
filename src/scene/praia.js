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
  y += (fbm(x * 0.22, z * 0.22) - 0.5) * 0.14 * smoothstep(1, 8, d); // relevo miúdo
  return y;
}

export const GLSL_PRAIA = /* glsl */ `
  float linhaMar(float z) {
    return ${LINHA_MAR_X.toFixed(1)} + sin(z * 0.012) * 4.0 + sin(z * 0.031 + 1.3) * 1.2;
  }
  // Até onde a onda sobe na areia (em metros a partir da linha do mar)
  float alcanceOnda(float z, float t) {
    float fase = t * 0.55 + z * 0.018 + sin(z * 0.07) * 0.8;
    float onda = 0.5 + 0.5 * sin(fase);
    return 0.4 + 3.8 * onda * onda;
  }
`;
