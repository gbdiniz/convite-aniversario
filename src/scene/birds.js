import * as THREE from 'three';
import { rng } from './util.js';

// Gaivotas planando em círculos sobre o mar.
export function criarGaivotas({ quantidade = 7 } = {}) {
  const aleatorio = rng(5);
  const grupo = new THREE.Group();
  const corpoMat = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.7, side: THREE.DoubleSide });
  const asaGeo = new THREE.BufferGeometry();
  // asa: triângulo que sai do corpo para +x
  asaGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.12, 0.75, 0, -0.18], 3));
  asaGeo.computeVertexNormals();
  const pontaMat = new THREE.MeshStandardMaterial({ color: '#3b3f44', side: THREE.DoubleSide });
  const pontaGeo = new THREE.BufferGeometry();
  pontaGeo.setAttribute('position', new THREE.Float32BufferAttribute([0.6, 0, -0.04, 0.6, 0, -0.17, 0.78, 0, -0.18], 3));
  pontaGeo.computeVertexNormals();

  const aves = [];
  for (let i = 0; i < quantidade; i++) {
    const ave = new THREE.Group();
    const corpo = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.5, 5), corpoMat);
    corpo.rotation.x = -Math.PI / 2;
    ave.add(corpo);
    const asas = [];
    for (const lado of [1, -1]) {
      const asa = new THREE.Group();
      asa.add(new THREE.Mesh(asaGeo, corpoMat), new THREE.Mesh(pontaGeo, pontaMat));
      asa.scale.x = lado;
      ave.add(asa);
      asas.push(asa);
    }
    const escala = 1.4 + aleatorio() * 0.6;
    ave.scale.setScalar(escala);
    grupo.add(ave);
    aves.push({
      ave,
      asas,
      centro: new THREE.Vector3(-40 - aleatorio() * 60, 14 + aleatorio() * 22, -20 - aleatorio() * 120),
      raio: 14 + aleatorio() * 26,
      velocidade: (0.08 + aleatorio() * 0.08) * (aleatorio() < 0.5 ? 1 : -1),
      fase: aleatorio() * 6.28,
    });
  }

  return {
    grupo,
    update(t) {
      for (const a of aves) {
        const ang = t * a.velocidade + a.fase;
        a.ave.position.set(
          a.centro.x + Math.cos(ang) * a.raio,
          a.centro.y + Math.sin(t * 0.5 + a.fase) * 1.5,
          a.centro.z + Math.sin(ang) * a.raio,
        );
        // olha na direção do movimento (tangente do círculo)
        const dir = Math.sign(a.velocidade);
        a.ave.rotation.set(0, -ang + (dir > 0 ? Math.PI : 0), dir * 0.25);
        const bate = Math.sin(t * 5 + a.fase);
        const planando = Math.sin(t * 0.6 + a.fase) > 0.2; // alterna batendo e planando
        const angulo = planando ? 0.12 : bate * 0.55;
        a.asas[0].rotation.z = angulo;
        a.asas[1].rotation.z = -angulo;
      }
    },
  };
}
