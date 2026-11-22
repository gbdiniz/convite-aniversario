import * as THREE from 'three';
import { criarCeu, criarNuvens } from './sky.js';
import { criarMar } from './water.js';
import { criarAreia } from './sand.js';
import { criarQuiosque } from './kiosk.js';
import { criarChurrasqueira } from './grill.js';
import { criarCoqueiros } from './palms.js';
import { criarCenario } from './props.js';
import { criarGaivotas } from './birds.js';

// Enquadramentos finais por proporção de tela. No desktop os cards ficam à esquerda
// (sobre o mar); no celular os cards sobem por baixo, então o quiosque fica no alto do quadro.
export function poseFinal(aspecto) {
  if (aspecto < 0.75) {
    return { pos: new THREE.Vector3(0.5, 1.9, 15), alvo: new THREE.Vector3(11.5, 5.0, -7.5), fov: 68 };
  }
  if (aspecto < 1.25) {
    return { pos: new THREE.Vector3(-3, 1.8, 12), alvo: new THREE.Vector3(7.5, 4.2, -11), fov: 56 };
  }
  return { pos: new THREE.Vector3(-3, 1.7, 9), alvo: new THREE.Vector3(5, 3.8, -14), fov: 50 };
}

export function detectarQualidade() {
  const forcada = new URLSearchParams(location.search).get('qualidade');
  if (forcada === 'alta' || forcada === 'baixa') return forcada;
  const toque = matchMedia('(pointer: coarse)').matches;
  return toque || Math.min(screen.width, screen.height) < 600 ? 'baixa' : 'alta';
}

export async function criarCena(canvas, { fonte, aoProgresso = () => {} }) {
  const qualidade = detectarQualidade();
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: qualidade === 'alta',
    powerPreference: 'high-performance',
    preserveDrawingBuffer: new URLSearchParams(location.search).has('captura'),
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, qualidade === 'alta' ? 2 : 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const ajuste = new URLSearchParams(location.search); // ajustes finos durante o desenvolvimento
  renderer.toneMappingExposure = Number(ajuste.get('exp') || 0.18);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#d4e6ef', 260, 4200);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 20000);

  // Carregamento (só a textura de normais da água é arquivo; o resto é gerado em código)
  const gerente = new THREE.LoadingManager();
  gerente.onProgress = (_url, carregados, total) => aoProgresso(carregados / total);
  const normais = await new THREE.TextureLoader(gerente).loadAsync('/textures/waternormals.jpg');
  normais.wrapS = normais.wrapT = THREE.RepeatWrapping;

  // Céu e luz ambiente vinda do próprio céu
  const ceu = criarCeu();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const cenaEnv = new THREE.Scene();
  cenaEnv.add(ceu.sky);
  const ambiente = pmrem.fromScene(cenaEnv).texture;
  scene.environment = ambiente;
  scene.environmentIntensity = Number(ajuste.get('env') || 0.35);
  scene.add(ceu.sky);
  pmrem.dispose();

  const sol = new THREE.DirectionalLight('#fff0d4', Number(ajuste.get('sol') || 4.4));
  const centroSombra = new THREE.Vector3(9, 0, -6);
  sol.position.copy(ceu.sol).multiplyScalar(140).add(centroSombra);
  sol.target.position.copy(centroSombra);
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(qualidade === 'alta' ? 2048 : 1024);
  const c = sol.shadow.camera;
  c.left = -30;
  c.right = 30;
  c.top = 30;
  c.bottom = -30;
  c.near = 40;
  c.far = 260;
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.03;
  scene.add(sol, sol.target);

  const mar = criarMar({ qualidade, sol: ceu.sol, normais, fog: true });
  const areia = criarAreia({ qualidade });
  const quiosque = criarQuiosque({ fonte });
  const churrasqueira = criarChurrasqueira({ posicao: quiosque.posChurrasqueira, qualidade });
  const coqueiros = criarCoqueiros();
  const cenario = criarCenario({ qualidade });
  const gaivotas = criarGaivotas();
  const nuvens = criarNuvens({ quantidade: qualidade === 'alta' ? 46 : 30 });
  scene.add(mar.mesh, areia.mesh, quiosque.grupo, churrasqueira.grupo, coqueiros.grupo, cenario.grupo, gaivotas.grupo, nuvens.grupo);

  const animaveis = [ceu, mar, areia, quiosque, churrasqueira, coqueiros, gaivotas];

  // Câmera controlada por um "rig": a intro mexe no rig, o parallax soma um deslocamento.
  const rig = { pos: new THREE.Vector3(), alvo: new THREE.Vector3(), rolagem: 0 };
  const final = poseFinal(innerWidth / innerHeight);
  rig.pos.copy(final.pos);
  rig.alvo.copy(final.alvo);
  let deslocamento = { x: 0, y: 0 };
  const direita = new THREE.Vector3();
  const frente = new THREE.Vector3();
  const cima = new THREE.Vector3(0, 1, 0);

  function aplicarCamera() {
    frente.subVectors(rig.alvo, rig.pos).normalize();
    direita.crossVectors(frente, cima).normalize();
    camera.position.copy(rig.pos).addScaledVector(direita, deslocamento.x * 0.9).addScaledVector(cima, -deslocamento.y * 0.35);
    camera.up.set(0, 1, 0);
    camera.lookAt(rig.alvo);
    if (rig.rolagem) camera.rotateZ(rig.rolagem);
  }

  function redimensionar() {
    const largura = canvas.clientWidth || innerWidth;
    const altura = canvas.clientHeight || innerHeight;
    renderer.setSize(largura, altura, false);
    camera.aspect = largura / altura;
    churrasqueira.setAlturaTela(altura * renderer.getPixelRatio());
    camera.updateProjectionMatrix();
  }
  redimensionar();

  const relogio = new THREE.Timer();
  let aoQuadro = null;
  function quadro(agora) {
    relogio.update(agora);
    const t = relogio.getElapsed();
    for (const a of animaveis) a.update(t);
    if (aoQuadro) aoQuadro(t);
    aplicarCamera();
    renderer.render(scene, camera);
  }

  return {
    qualidade,
    renderer,
    scene,
    camera,
    rig,
    nuvens,
    poseFinal: () => poseFinal(camera.aspect),
    definirFov(fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    definirDeslocamento(d) {
      deslocamento = d;
    },
    aoQuadro(fn) {
      aoQuadro = fn;
    },
    redimensionar,
    iniciar() {
      renderer.setAnimationLoop(quadro);
    },
    renderizarUmQuadro: quadro,
  };
}
