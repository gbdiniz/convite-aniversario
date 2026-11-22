import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Carregador único de GLB (com Draco) para os modelos de public/models
let draco = null;

export async function carregarGlb(url, gerente) {
  if (!draco) {
    draco = new DRACOLoader(gerente);
    draco.setDecoderPath('/draco/');
  }
  const loader = new GLTFLoader(gerente);
  loader.setDRACOLoader(draco);
  return loader.loadAsync(url);
}

// Primeira malha com esse nome (o nó do Blender vira um Mesh com o mesmo nome)
export function malha(gltf, nome) {
  const o = gltf.scene.getObjectByName(nome);
  if (!o) throw new Error(`modelo sem "${nome}"`);
  if (o.isMesh) return o;
  let achada = null;
  o.traverse((f) => {
    if (!achada && f.isMesh) achada = f;
  });
  return achada;
}
