import * as THREE from 'three';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const suave = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Trajeto "do céu à praia": começa entre as nuvens olhando o horizonte e mergulha
// até a altura dos olhos, de frente para o quiosque.
function montarCurvas(final) {
  const pos = new THREE.CatmullRomCurve3(
    [V(-160, 250, 200), V(-120, 175, 130), V(-62, 78, 78), V(-24, 18, 40), final.pos.clone()],
    false,
    'centripetal',
  );
  const alvo = new THREE.CatmullRomCurve3(
    [V(-70, 215, -260), V(-35, 70, -120), V(-4, 0, -40), V(4, 1, -16), final.alvo.clone()],
    false,
    'centripetal',
  );
  return { pos, alvo };
}

// Posiciona a câmera no ponto de partida (atrás do portal, antes do toque)
export function posicionarInicio(cena) {
  const { pos, alvo } = montarCurvas(cena.poseFinal());
  pos.getPointAt(0, cena.rig.pos);
  alvo.getPointAt(0, cena.rig.alvo);
  cena.definirFov(70);
  cena.nuvens.opacidade(1);
}

// Animação dos textos e cards (vale também sem 3D)
function animarConteudo(tl, inicio, reduzido) {
  const nome = new SplitText('#titulo-nome', { type: 'chars', mask: 'chars' });
  const idade = new SplitText('#titulo-idade', { type: 'chars', mask: 'chars' });
  gsap.set(['#titulo-nome', '#titulo-idade'], { autoAlpha: 1 });

  if (reduzido) {
    tl.from([...nome.chars, ...idade.chars], { autoAlpha: 0, duration: 0.6 }, inicio)
      .to('[data-intro]', { autoAlpha: 1, duration: 0.6 }, inicio)
      .to('[data-card]', { autoAlpha: 1, duration: 0.6 }, inicio + 0.2);
    return;
  }

  tl.from(nome.chars, { yPercent: 110, duration: 0.9, ease: 'expo.out', stagger: 0.045 }, inicio)
    .from(idade.chars, { yPercent: 110, rotate: 8, duration: 1.1, ease: 'back.out(1.8)', stagger: 0.08 }, inicio + 0.35)
    .fromTo('[data-intro="kicker"]', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.12 }, inicio + 0.55)
    .fromTo('[data-card]', { autoAlpha: 0, y: 36 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.09 }, inicio + 0.9)
    .fromTo('[data-intro="dica"]', { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power2.out' }, inicio + 1.3);
}

export function criarIntro({ cena, curta = false, reduzido = false, aoTerminar }) {
  const tl = gsap.timeline({ paused: true, onComplete: aoTerminar });
  gsap.set(['#titulo-nome', '#titulo-idade'], { autoAlpha: 0 });

  if (!cena || reduzido) {
    if (cena) {
      const final = cena.poseFinal();
      cena.rig.pos.copy(final.pos);
      cena.rig.alvo.copy(final.alvo);
      cena.definirFov(final.fov);
      cena.nuvens.opacidade(0);
    }
    animarConteudo(tl, 0.1, true);
    return { tl, aoRedimensionar() {} };
  }

  let curvas = montarCurvas(cena.poseFinal());
  const estado = { p: 0, fov: 70 };
  const aplicar = () => {
    curvas.pos.getPointAt(estado.p, cena.rig.pos);
    curvas.alvo.getPointAt(estado.p, cena.rig.alvo);
    // leve inclinação durante o mergulho, zerando ao pousar
    cena.rig.rolagem = Math.sin(estado.p * Math.PI) * 0.1 * (1 - estado.p);
    cena.definirFov(estado.fov);
    cena.nuvens.opacidade(1 - suave(0.22, 0.5, estado.p));
  };

  const duracao = curta ? 3.4 : 6.6;
  tl.to(estado, { p: 1, duration: duracao, ease: 'power3.inOut', onUpdate: aplicar }, 0).to(
    estado,
    { fov: cena.poseFinal().fov, duration: duracao, ease: 'power2.inOut' },
    0,
  );
  animarConteudo(tl, duracao - (curta ? 1.2 : 1.9), false);

  return {
    tl,
    // se a tela girar no meio da intro, o ponto de chegada muda
    aoRedimensionar() {
      const final = cena.poseFinal();
      curvas = montarCurvas(final);
      aplicar();
    },
  };
}
