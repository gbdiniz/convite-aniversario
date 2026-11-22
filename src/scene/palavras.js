import * as THREE from 'three';
import { gsap } from 'gsap';
import { geometriasLinha } from './letters.js';
import { rng } from './util.js';

// "CHURRASCO" e "BEBIDAS" em letras 3D (Oswald creme, como o nome) em pé no deck, na frente
// da churrasqueira e do balcão. Só aparecem na parada "Comes & bebes": caem do céu quando a
// câmera chega e somem quando ela sai. Acima de cada palavra há uma âncora para o botão "?"
// (HTML), que abre o card daquele tópico.
export function criarPalavras({ fonte, material, pontos }) {
  const K = pontos.quiosque;
  const deckY = pontos.deck.y;
  const G = pontos.churrasqueira;
  const B = pontos.bebidas;
  const aleatorio = rng(23);

  // direção de onde a câmera olha (do lado do mar, por cima do deck) e o eixo "direita" da tela
  const deOnde = new THREE.Vector3(-0.8, 0, -0.6).normalize();
  const frente = deOnde.clone().negate();
  const direita = new THREE.Vector3(-frente.z, 0, frente.x);
  // CHURRASCO na frente da churrasqueira; BEBIDAS à direita e mais ao fundo, na frente do balcão.
  // O escalonamento em diagonal (com a câmera alta) evita que uma palavra cubra a outra.
  const posChurrasco = new THREE.Vector3(G.x - 1.4, deckY, G.z - 0.25);
  const posBebidas = posChurrasco.clone().addScaledVector(direita, 2.6).addScaledVector(frente, 1.6).setY(deckY);
  const centro = posChurrasco.clone().lerp(posBebidas, 0.5);
  const cameraPos = (distancia, altura) => centro.clone().addScaledVector(deOnde, distancia).setY(deckY + altura);
  const alvoOlhar = cameraPos(8.5, 2.5);

  const grupo = new THREE.Group();
  const letras = [];

  function palavra(texto, pos, tamanho) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = Math.atan2(alvoOlhar.x - pos.x, alvoOlhar.z - pos.z);
    const { itens } = geometriasLinha(fonte, texto, tamanho, 0.16, 0.03);
    itens.forEach((it, i) => {
      const m = new THREE.Mesh(it.geo, material);
      m.castShadow = true;
      m.receiveShadow = true;
      m.position.set(it.x, 0, 0);
      m.userData.final = m.position.clone();
      m.userData.rotFinal = new THREE.Euler((aleatorio() - 0.5) * 0.04, (aleatorio() - 0.5) * 0.12, (aleatorio() - 0.5) * 0.08);
      m.userData.indice = i;
      m.visible = false;
      g.add(m);
      letras.push(m);
    });
    grupo.add(g);
    return pos.clone().add(new THREE.Vector3(0, tamanho + 0.55, 0));
  }

  const ancoras = {
    churrasco: palavra('CHURRASCO', posChurrasco, 0.42),
    bebidas: palavra('BEBIDAS', posBebidas, 0.42),
  };

  let tl = null;
  return {
    grupo,
    ancoras,
    foco: centro.clone().setY(deckY + 0.7),
    sombra: centro.clone().setY(0),
    cameraPos,
    visivel: false,
    mostrar() {
      tl?.kill();
      this.visivel = true;
      tl = gsap.timeline();
      letras.forEach((m, n) => {
        const f = m.userData.final;
        const rf = m.userData.rotFinal;
        const inicio = n * 0.05;
        tl.set(m, { visible: true }, inicio)
          .fromTo(m.position, { y: f.y + 3.2 }, { y: f.y, duration: 0.55, ease: 'power2.in' }, inicio)
          .fromTo(m.rotation, { x: (aleatorio() - 0.5) * 1.2, y: (aleatorio() - 0.5) * 1.6, z: (aleatorio() - 0.5) * 1 }, { x: rf.x, y: rf.y, z: rf.z, duration: 0.55, ease: 'power1.out' }, inicio)
          .to(m.scale, { x: 1.12, y: 0.74, z: 1.12, duration: 0.06, ease: 'power2.out' }, inicio + 0.55)
          .to(m.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'elastic.out(1.1, 0.35)' }, inicio + 0.61)
          .to(m.position, { y: f.y + 0.18, duration: 0.16, ease: 'power2.out' }, inicio + 0.58)
          .to(m.position, { y: f.y, duration: 0.2, ease: 'bounce.out' }, inicio + 0.74);
      });
      return tl;
    },
    pousar() {
      tl?.kill();
      this.visivel = true;
      for (const m of letras) {
        m.visible = true;
        m.position.copy(m.userData.final);
        m.rotation.copy(m.userData.rotFinal);
        m.scale.set(1, 1, 1);
      }
    },
    esconder() {
      tl?.kill();
      this.visivel = false;
      for (const m of letras) m.visible = false;
    },
  };
}
