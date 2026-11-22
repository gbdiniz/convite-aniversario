import './styles.css';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/dm-sans';
import { gsap } from 'gsap';
import { config } from './config.js';
import { lerConvidado } from './ui/personalize.js';
import { linkGoogleAgenda } from './ui/calendar.js';
import { montarRsvp } from './ui/rsvp.js';
import { criarSom } from './ui/audio.js';
import { criarParallax } from './scene/parallax.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const CHAVE_VISTO = 'convite-gabriel19-visto';

// ---------- Textos vindos do config ----------
function preencherTextos(convidado) {
  const { aniversariante: a, evento, local, rsvp } = config;
  const textos = {
    dataExtenso: evento.dataExtenso,
    horaTexto: evento.horaTexto,
    quiosque: local.quiosque,
    ponto: local.ponto,
    praia: local.praia,
    endereco: local.endereco,
    estacionamento: config.estacionamento,
    prazoTexto: rsvp.prazoTexto,
    maxAcompanhantes: String(rsvp.maxAcompanhantes),
  };
  document.querySelectorAll('[data-texto]').forEach((el) => {
    el.textContent = textos[el.dataset.texto] ?? '';
  });
  $('#titulo-nome').textContent = a.nome;
  $('#titulo-idade').textContent = String(a.idade);
  $('#chamada').textContent = `Bora comemorar meus ${a.idade} na praia!`;
  $('[data-link="google-agenda"]').href = linkGoogleAgenda(config);
  $('[data-link="maps"]').href = local.mapsUrl;
  $('[data-link="waze"]').href = local.wazeUrl;
  if (config.estacionamento) $('#card-estacionamento').dataset.ativo = '';

  $('#saudacao').textContent = convidado ? `${convidado.primeiro}, esse convite é seu!` : 'Esse convite é seu!';
  $('#portal-texto').textContent = convidado ? `${convidado.primeiro}, chegou um convite pra você` : 'Chegou um convite pra você';
}

function webglDisponivel() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const lerVisto = () => {
  try {
    return localStorage.getItem(CHAVE_VISTO) === '1';
  } catch {
    return false;
  }
};
const marcarVisto = () => {
  try {
    localStorage.setItem(CHAVE_VISTO, '1');
  } catch {
    /* sem armazenamento */
  }
};

async function iniciar() {
  const convidado = lerConvidado();
  preencherTextos(convidado);
  montarRsvp({ convidado });

  const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const parallax = criarParallax();
  const som = criarSom();
  const canvas = $('#cena');
  const barra = $('#portal-barra');
  const abrir = $('#abrir');
  const progresso = (p) => gsap.to(barra, { width: `${Math.round(p * 100)}%`, duration: 0.4, ease: 'power2.out' });

  progresso(0.15);
  const modIntro = await import('./intro.js');
  let cena = null;
  try {
    if (!webglDisponivel() || params.has('sem3d')) throw new Error('WebGL indisponível');
    await document.fonts.load('800 64px "Bricolage Grotesque Variable"');
    const { criarCena } = await import('./scene/index.js');
    progresso(0.4);
    cena = await criarCena(canvas, {
      fonte: '"Bricolage Grotesque Variable", sans-serif',
      aoProgresso: (p) => progresso(0.4 + p * 0.4),
    });
    modIntro.posicionarInicio(cena);
    await cena.renderer.compileAsync(cena.scene, cena.camera);
    cena.iniciar();
  } catch (erro) {
    console.warn('[cena] seguindo sem 3D:', erro);
    cena = null;
    canvas.remove();
    $('#poster').dataset.ativo = '';
  }
  progresso(1);

  let intro = null;
  let terminou = false;
  let ultimo = performance.now();
  cena?.aoQuadro(() => {
    const agora = performance.now();
    const dt = Math.min(0.1, (agora - ultimo) / 1000);
    ultimo = agora;
    cena.definirDeslocamento(parallax.passo(dt));
  });

  function irParaPoseFinal() {
    if (!cena) return;
    const final = cena.poseFinal();
    cena.rig.pos.copy(final.pos);
    cena.rig.alvo.copy(final.alvo);
    cena.rig.rolagem = 0;
    cena.definirFov(final.fov);
    cena.nuvens.opacidade(0);
  }

  function terminar() {
    terminou = true;
    irParaPoseFinal();
    document.body.classList.remove('overflow-hidden');
    $('#convite').inert = false;
    parallax.ligar(true);
    const pular = $('#pular');
    if (getComputedStyle(pular).visibility === 'visible') gsap.to(pular, { autoAlpha: 0, duration: 0.3 });
    gsap.to('#som', { autoAlpha: 1, duration: 0.5 });
  }

  addEventListener('resize', () => {
    if (!cena) return;
    cena.redimensionar();
    if (terminou) irParaPoseFinal();
    else intro?.aoRedimensionar();
  });

  function abrirConvite() {
    parallax.pedirPermissao(); // precisa acontecer dentro do toque (iOS)
    const curta = lerVisto();
    marcarVisto();
    intro = modIntro.criarIntro({ cena, curta, reduzido, aoTerminar: terminar });
    gsap.to('#portal', { autoAlpha: 0, y: -12, duration: 0.6, ease: 'power2.in', onComplete: () => $('#portal').remove() });
    if (!reduzido && cena) gsap.to('#pular', { autoAlpha: 1, duration: 0.4, delay: 0.8 });
    intro.tl.play();
  }

  $('#pular').addEventListener('click', () => intro?.tl.progress(1));
  $('#som').addEventListener('click', async () => {
    const ligado = await som.alternar();
    const botao = $('#som');
    botao.setAttribute('aria-pressed', String(ligado));
    botao.setAttribute('aria-label', ligado ? 'Desligar som da praia' : 'Ligar som da praia');
    botao.querySelector('[data-som="on"]').classList.toggle('hidden', !ligado);
    botao.querySelector('[data-som="off"]').classList.toggle('hidden', ligado);
  });

  abrir.addEventListener('click', abrirConvite, { once: true });
  abrir.disabled = false;
  $('#abrir-texto').textContent = 'Abrir convite';
  gsap.to('[data-carregando]', { autoAlpha: 0, height: 0, marginTop: 0, duration: 0.4, delay: 0.3 });

  // Atalhos para capturas e testes: ?pose=final pula portal e intro; ?sem-ui esconde a interface
  if (params.get('pose') === 'final') {
    $('#portal').remove();
    intro = modIntro.criarIntro({ cena, curta: true, reduzido: true, aoTerminar: terminar });
    intro.tl.progress(1);
  }
  if (params.has('sem-ui')) {
    for (const s of ['#convite', '#som', '#pular', '#portal']) $(s)?.remove();
  }
}

document.body.classList.add('overflow-hidden');
iniciar();
