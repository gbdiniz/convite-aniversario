import * as THREE from 'three';
import { criarCeu } from './sky.js';
import { criarMar } from './water.js';
import { criarAreia } from './sand.js';
import { criarQuiosque } from './kiosk.js';
import { criarChurrasqueira } from './grill.js';
import { criarCoqueiros } from './palms.js';
import { criarCenario, CAMADA_ORLA } from './props.js';
import { carregarGlb } from './modelos.js';
import { criarGaivotas } from './birds.js';
import { criarLetras } from './letters.js';
import { criarOndas } from './ondas.js';
import { criarLamina } from './lamina.js';
import { criarDetalhes } from './detalhes.js';
import { criarVidaMarinha } from './vidaMarinha.js';
import { criarPalavras } from './palavras.js';

export function detectarQualidade() {
  const forcada = new URLSearchParams(location.search).get('qualidade');
  if (forcada === 'alta' || forcada === 'baixa') return forcada;
  const toque = matchMedia('(pointer: coarse)').matches;
  return toque || Math.min(screen.width, screen.height) < 600 ? 'baixa' : 'alta';
}

export async function criarCena(canvas, { fonte, nome, idade, aoProgresso = () => {} }) {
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

  // Carregamento: normais da água e relevo da areia (texturas) e os modelos GLB
  const gerente = new THREE.LoadingManager();
  gerente.onProgress = (_url, carregados, total) => aoProgresso(carregados / total);
  const normais = await new THREE.TextureLoader(gerente).loadAsync('/textures/waternormals.jpg');
  normais.wrapS = normais.wrapT = THREE.RepeatWrapping;
  const relevoAreia = await new THREE.TextureLoader(gerente).loadAsync('/textures/areia_normal.jpg');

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
  // A área de sombra acompanha a parada atual (as letras ficam longe do quiosque)
  function focarSombra(ponto) {
    sol.target.position.copy(ponto);
    sol.position.copy(ceu.sol).multiplyScalar(140).add(ponto);
  }
  focarSombra(new THREE.Vector3(0, 0, 40));
  sol.castShadow = true;
  sol.shadow.mapSize.setScalar(qualidade === 'alta' ? 2048 : 1024);
  const c = sol.shadow.camera;
  c.left = -26;
  c.right = 26;
  c.top = 26;
  c.bottom = -26;
  c.near = 40;
  c.far = 260;
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.03;
  scene.add(sol, sol.target);
  // Luz de preenchimento vinda da terra (lado da câmera na vista do mar): o sol do meio-dia
  // fica atrás das letras e deixaria a frente delas na sombra.
  const preenchimento = new THREE.DirectionalLight('#fff1dc', Number(ajuste.get('fill') || 3.2));
  preenchimento.position.set(60, 22, 18);
  scene.add(preenchimento);

  const mar = criarMar({ qualidade, sol: ceu.sol, normais, fog: true });
  const areia = criarAreia({ qualidade, relevo: relevoAreia });
  const ondas = criarOndas({ qualidade, sol: ceu.sol });
  const lamina = criarLamina({ qualidade, sol: ceu.sol });
  const quiosque = await criarQuiosque({ fonte, gerente });
  const churrasqueira = criarChurrasqueira({ ancora: quiosque.ancoraChurrasqueira, materialBrasa: quiosque.materialBrasa, qualidade });
  const modelosPraia = await carregarGlb('/models/praia.glb', gerente);
  const coqueiros = criarCoqueiros({ modelos: modelosPraia });
  const cenario = criarCenario({ qualidade, modelos: modelosPraia });
  // barracas e coqueiros ficam na camada da orla: câmera e sombra veem, o reflexo da água não
  camera.layers.enable(CAMADA_ORLA);
  sol.shadow.camera.layers.enable(CAMADA_ORLA);
  const gaivotas = criarGaivotas();
  const letras = await criarLetras({ nome, idade });
  const modelosMar = await carregarGlb('/models/mar.glb', gerente);
  const detalhes = criarDetalhes({ modelos: modelosMar, palco: letras.palco, pontos: quiosque.pontos, qualidade });
  const vidaMarinha = criarVidaMarinha({ modelos: modelosMar, palco: letras.palco });
  const palavras = criarPalavras({ fonte: letras.fonte, material: letras.material, pontos: quiosque.pontos });
  scene.add(
    mar.mesh, areia.mesh, ondas.mesh, lamina.mesh, quiosque.grupo, churrasqueira.grupo, coqueiros.grupo,
    cenario.grupo, gaivotas.grupo, letras.grupo, detalhes.grupo, vidaMarinha.grupo, palavras.grupo,
  );

  const animaveis = [ceu, mar, areia, ondas, lamina, quiosque, churrasqueira, coqueiros, gaivotas, letras, detalhes, vidaMarinha];

  // Câmera controlada por um "rig": o tour mexe no rig, o parallax soma um deslocamento
  // e o tremor (impacto do "19") soma um ruído curto.
  const rig = { pos: new THREE.Vector3(), alvo: new THREE.Vector3(), rolagem: 0 };
  let deslocamento = { x: 0, y: 0 };
  const tremor = { forca: 0 };
  const direita = new THREE.Vector3();
  const frente = new THREE.Vector3();
  const cima = new THREE.Vector3(0, 1, 0);

  function aplicarCamera() {
    frente.subVectors(rig.alvo, rig.pos).normalize();
    direita.crossVectors(frente, cima).normalize();
    camera.position.copy(rig.pos).addScaledVector(direita, deslocamento.x * 0.9).addScaledVector(cima, -deslocamento.y * 0.35);
    if (tremor.forca > 0.001) {
      camera.position.x += (Math.random() - 0.5) * tremor.forca;
      camera.position.y += (Math.random() - 0.5) * tremor.forca;
    }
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
    letras.poeira.setAlturaTela(altura * renderer.getPixelRatio());
    vidaMarinha.setAlturaTela(altura * renderer.getPixelRatio());
    camera.updateProjectionMatrix();
  }
  redimensionar();

  const relogio = new THREE.Timer();
  let aoQuadro = null;
  function quadro(agora) {
    relogio.update(agora);
    const t = relogio.getElapsed();
    const dt = Math.min(0.1, relogio.getDelta());
    for (const a of animaveis) a.update(t, dt);
    tremor.forca *= Math.exp(-dt * 7);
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
    letras,
    palavras,
    pontos: quiosque.pontos,
    focarSombra,
    tremer(forca) {
      tremor.forca = Math.max(tremor.forca, forca);
    },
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
