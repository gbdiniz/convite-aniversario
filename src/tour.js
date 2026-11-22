import * as THREE from 'three';
import { gsap } from 'gsap';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// "lado": desktop (card à esquerda, objeto à direita). "baixo": celular/tablet (card sobe por baixo).
export const layoutAtual = () => (innerWidth >= 1024 ? 'lado' : 'baixo');

// Calcula para onde a câmera olha de modo que `foco` apareça na posição de tela
// desejada (tela.x e tela.y em -1..1, como coordenadas normalizadas).
function enquadrar(pos, foco, tela, fov, aspecto) {
  const d = foco.clone().sub(pos);
  const dist = d.length();
  d.normalize();
  const yaw = Math.atan2(d.x, d.z);
  const pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
  const meiaV = THREE.MathUtils.degToRad(fov / 2);
  const meiaH = Math.atan(Math.tan(meiaV) * aspecto);
  // girar a câmera para a esquerda faz o foco aparecer à direita (e vice-versa)
  const yawCam = yaw + Math.atan(tela.x * Math.tan(meiaH));
  const pitchCam = pitch - Math.atan(tela.y * Math.tan(meiaV));
  return pos
    .clone()
    .add(V(Math.cos(pitchCam) * Math.sin(yawCam), Math.sin(pitchCam), Math.cos(pitchCam) * Math.cos(yawCam)).multiplyScalar(dist));
}

// As paradas usam pontos da cena (letras, lousa, quiosque...). Posição da câmera por layout.
export function montarParadas(cena) {
  const { pontos, letras, palavras } = cena;
  const c = letras.palco.centro;
  const lousa = pontos.lousa.clone().add(V(0, 0.85, 0));
  const placa = pontos.placa.clone();
  const mesa = pontos.mesa.clone().add(V(0, 1.5, 0));
  const mesaBaixo = pontos.mesa.clone().add(V(0, 1.1, 0));
  const frenteLousa = V(-3, 0, 9).sub(pontos.lousa).setY(0).normalize();
  // a placa do quiosque foi modelada virada para (-18,5 ; 17) a partir do centro do quiosque
  const frentePlaca = V(-18.5, 0, 17).normalize();

  return {
    inicio: {
      foco: c,
      sombra: V(c.x + 4, 0, c.z),
      // câmera baixa, rente à areia, um pouco de lado para ver as linhas giradas
      lado: { pos: V(c.x + 10, 1.45, c.z + 3.4), tela: { x: 0.16, y: 0.02 }, fov: 50 },
      // mesma direção da câmera do desktop (offset 10 : 3,4), só que mais longe para caber em pé
      baixo: { pos: V(c.x + 14.7, 1.65, c.z + 5.0), tela: { x: 0.2, y: -0.02 }, fov: 66 },
    },
    quando: {
      foco: lousa,
      sombra: pontos.lousa,
      // a data está na lousa: ela é a protagonista (o card só tem os botões de agenda)
      lado: { pos: lousa.clone().addScaledVector(frenteLousa, 2.9).add(V(0, 0.3, 0)), tela: { x: 0.3, y: 0.04 }, fov: 46 },
      baixo: { pos: lousa.clone().addScaledVector(frenteLousa, 3.6).add(V(0, 0.35, 0)), tela: { x: 0, y: 0.2 }, fov: 56 },
    },
    onde: {
      // de frente para a placa (ela aponta para frentePlaca), um pouco abaixo dela para pegar o quiosque
      foco: placa.clone().add(V(0, -1.2, 0)),
      focoBaixo: placa.clone().add(V(0, -0.2, 0)),
      sombra: pontos.quiosque,
      lado: { pos: placa.clone().addScaledVector(frentePlaca, 16).setY(placa.y - 1.9), tela: { x: 0.44, y: 0.02 }, fov: 46 },
      baixo: { pos: placa.clone().addScaledVector(frentePlaca, 12.5).setY(placa.y - 2.9), tela: { x: 0, y: 0.42 }, fov: 58 },
    },
    comes: {
      // as palavras CHURRASCO e BEBIDAS em pé no deck, com a churrasqueira e o balcão atrás
      foco: palavras.foco,
      sombra: palavras.sombra,
      // câmera abaixo das bandeirinhas da borda do deck; no desktop, conjunto à direita do card
      lado: { pos: palavras.cameraPos(10.5, 2.6), tela: { x: 0.6, y: 0.0 }, fov: 48 },
      baixo: { pos: palavras.cameraPos(13, 3.1), tela: { x: 0.08, y: 0.3 }, fov: 56 },
    },
    confirmar: {
      foco: mesa,
      focoBaixo: mesaBaixo,
      sombra: pontos.mesa.clone().setY(0),
      lado: { pos: V(2.6, 2.3, -2.4), tela: { x: 0.36, y: -0.02 }, fov: 50 },
      baixo: { pos: V(1.6, 3.0, -0.4), tela: { x: 0, y: 0.52 }, fov: 62 },
    },
  };
}

function poseDe(parada, cena) {
  const layout = layoutAtual();
  const cfg = parada[layout];
  return {
    pos: cfg.pos.clone(),
    alvo: enquadrar(cfg.pos, (layout === 'baixo' && parada.focoBaixo) || parada.foco, cfg.tela, cfg.fov, cena.camera.aspect),
    fov: cfg.fov,
  };
}

export function criarTour({ cena, aoChegar = () => {}, reduzido = false }) {
  const paradas = montarParadas(cena);
  let atual = null;
  let tween = null;
  const sombraAtual = new THREE.Vector3();

  function aplicarInstantaneo(nome) {
    const pose = poseDe(paradas[nome], cena);
    cena.rig.pos.copy(pose.pos);
    cena.rig.alvo.copy(pose.alvo);
    cena.definirFov(pose.fov);
    sombraAtual.copy(paradas[nome].sombra);
    cena.focarSombra(sombraAtual);
  }

  function irPara(nome, { instantaneo = false } = {}) {
    if (!paradas[nome]) return;
    const anterior = atual;
    atual = nome;
    tween?.kill();
    if (instantaneo) {
      aplicarInstantaneo(nome);
      aoChegar(nome, anterior);
      return;
    }

    const destino = poseDe(paradas[nome], cena);
    const p0 = cena.rig.pos.clone();
    const a0 = cena.rig.alvo.clone();
    const fov0 = cena.camera.fov;
    const s0 = sombraAtual.clone();
    const s1 = paradas[nome].sombra.clone();
    const distancia = p0.distanceTo(destino.pos);

    if (reduzido) {
      // sem voo: troca rápida com fade feito pela interface
      aplicarInstantaneo(nome);
      aoChegar(nome, anterior);
      return;
    }

    // arco: o meio do caminho sobe e recua um pouco, como um drone baixo
    const meio = p0.clone().lerp(destino.pos, 0.5);
    meio.y += Math.min(9, 1.2 + distancia * 0.14);
    const curva = new THREE.QuadraticBezierCurve3(p0, meio, destino.pos);
    const estado = { p: 0 };
    tween = gsap.to(estado, {
      p: 1,
      duration: THREE.MathUtils.clamp(1.0 + distancia * 0.018, 1.2, 2.1),
      ease: 'power2.inOut',
      onUpdate() {
        curva.getPoint(estado.p, cena.rig.pos);
        cena.rig.alvo.lerpVectors(a0, destino.alvo, estado.p);
        cena.definirFov(THREE.MathUtils.lerp(fov0, destino.fov, estado.p));
        sombraAtual.lerpVectors(s0, s1, estado.p);
        cena.focarSombra(sombraAtual);
      },
      onComplete: () => aoChegar(nome, anterior),
    });
  }

  return {
    paradas,
    get atual() {
      return atual;
    },
    irPara,
    // tela girou ou mudou de tamanho: reposiciona na parada atual
    reenquadrar() {
      if (atual && !tween?.isActive()) aplicarInstantaneo(atual);
    },
  };
}
