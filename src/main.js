import './styles.css';
import '@fontsource-variable/oswald';
import '@fontsource-variable/inter';
import { gsap } from 'gsap';
import { config } from './config.js';
import { lerConvidado } from './ui/personalize.js';
import { linkGoogleAgenda } from './ui/calendar.js';
import { montarRsvp } from './ui/rsvp.js';
import { criarSom } from './ui/audio.js';
import { criarParallax } from './scene/parallax.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const PARADAS = ['inicio', 'quando', 'onde', 'comes', 'confirmar'];

// Capturas automáticas rodam a poucos fps: sem isso o GSAP "segura" o tempo e as animações não terminam
if (params.has('semlag')) gsap.ticker.lagSmoothing(0);
if (params.has('lento')) gsap.globalTimeline.timeScale(0.2); // câmera lenta para revisar a coreografia

// ---------- Textos vindos do config ----------
function preencherTextos(convidado) {
  const { aniversariante: a, evento, local, rsvp } = config;
  const textos = {
    dataExtenso: evento.dataExtenso,
    diaSemana: evento.diaSemana,
    diaMes: evento.diaMes,
    horaTexto: evento.horaTexto,
    quiosque: local.quiosque,
    ponto: local.ponto,
    praia: local.praia,
    endereco: local.endereco,
    estacionamento: config.estacionamento,
    prazoTexto: rsvp.prazoTexto,
    maxAcompanhantes: String(rsvp.maxAcompanhantes),
  };
  $$('[data-texto]').forEach((el) => {
    el.textContent = textos[el.dataset.texto] ?? '';
  });
  $('#titulo-sr').textContent = `${a.nome}, ${a.idade} anos. `;
  // chamada com a idade como palavra de acento (Burnt Sienna, tamanho de display)
  const acento = document.createElement('span');
  acento.className = 'text-sienna';
  acento.textContent = String(a.idade);
  $('#chamada').replaceChildren('Bora comemorar meus ', acento, ' na praia!');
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

const paradaDoHash = () => {
  const h = location.hash.replace('#', '');
  return PARADAS.includes(h) ? h : 'inicio';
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

  let menuPronto = false; // o menu só funciona depois que as letras pousam
  let cardVisivel = null;

  // ---------- Cena 3D (ou imagem de reserva) ----------
  progresso(0.15);
  let cena = null;
  let tour = null;
  try {
    if (!webglDisponivel() || params.has('sem3d')) throw new Error('WebGL indisponível');
    await Promise.all([document.fonts.load('700 64px "Oswald Variable"'), document.fonts.load('300 32px "Inter Variable"')]);
    const [{ criarCena }, { criarTour }] = await Promise.all([import('./scene/index.js'), import('./tour.js')]);
    progresso(0.4);
    cena = await criarCena(canvas, {
      fonte: '"Oswald Variable", sans-serif',
      nome: config.aniversariante.nome,
      idade: config.aniversariante.idade,
      aoProgresso: (p) => progresso(0.4 + p * 0.4),
    });
    tour = criarTour({ cena, reduzido, aoChegar: chegou });
    tour.irPara('inicio', { instantaneo: true });
    await cena.renderer.compileAsync(cena.scene, cena.camera);
    cena.iniciar();
  } catch (erro) {
    console.warn('[cena] seguindo sem 3D:', erro);
    cena = null;
    tour = null;
    canvas.remove();
    $('#poster').dataset.ativo = '';
  }
  progresso(1);

  let ultimo = performance.now();
  cena?.aoQuadro(() => {
    const agora = performance.now();
    const dt = Math.min(0.1, (agora - ultimo) / 1000);
    ultimo = agora;
    cena.definirDeslocamento(parallax.passo(dt));
  });

  // ---------- Cards e menu ----------

  function marcarMenu(nome) {
    $$('[data-parada]').forEach((a) => {
      if (a.dataset.parada === nome) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function esconderCard() {
    if (!cardVisivel) return;
    const card = cardVisivel;
    cardVisivel = null;
    gsap.to(card, { autoAlpha: 0, y: 24, duration: 0.25, ease: 'power2.in', onComplete: () => (card.hidden = true) });
  }

  function mostrarCard(nome) {
    const card = $(`[data-card="${nome}"]`);
    if (!card) return;
    gsap.killTweensOf(card);
    card.hidden = false;
    cardVisivel = card;
    card.scrollTop = 0;
    gsap.fromTo(card, { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power3.out' });
    card.focus({ preventScroll: true });
  }

  function mostrarSaudacao(visivel) {
    gsap.to('#saudacao-bloco', { autoAlpha: visivel ? 1 : 0, y: visivel ? 0 : -10, duration: visivel ? 0.6 : 0.25, ease: 'power2.out' });
  }

  // Chegou na parada (fim do voo da câmera)
  function chegou(nome) {
    if (!menuPronto) return;
    if (nome === 'inicio') mostrarSaudacao(true);
    else mostrarCard(nome);
  }

  function navegar(nome) {
    if (!menuPronto) return;
    marcarMenu(nome);
    esconderCard();
    if (nome !== 'inicio') mostrarSaudacao(false);
    if (tour) tour.irPara(nome);
    else chegou(nome); // sem 3D: só troca o card
  }

  addEventListener('hashchange', () => navegar(paradaDoHash()));

  addEventListener('resize', () => {
    if (!cena) return;
    cena.redimensionar();
    tour.reenquadrar();
  });

  // Letras pousadas: aparece a saudação e o menu; se o link já trouxe uma parada (#confirmar), vai até ela
  function liberarMenu() {
    menuPronto = true;
    parallax.ligar(true);
    gsap.to(['#som', '#creditos-botao'], { autoAlpha: 1, duration: 0.5 });
    gsap.fromTo('#menu', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 });
    gsap.from('#menu li', { y: 16, autoAlpha: 0, duration: 0.5, ease: 'power3.out', stagger: 0.06 });
    const destino = paradaDoHash();
    marcarMenu(destino);
    if (destino === 'inicio') mostrarSaudacao(true);
    else gsap.delayedCall(0.6, () => navegar(destino));
  }

  function abrirConvite() {
    parallax.pedirPermissao(); // precisa acontecer dentro do toque (iOS)
    gsap.to('#portal', { autoAlpha: 0, y: -12, duration: 0.5, ease: 'power2.in', onComplete: () => $('#portal').remove() });
    if (!cena || reduzido) {
      cena?.letras.pousar();
      gsap.delayedCall(0.4, liberarMenu);
      return;
    }
    const queda = cena.letras.queda({
      aoImpacto: (peso) => {
        if (peso > 1) cena.tremer(0.12);
      },
    });
    queda.eventCallback('onComplete', liberarMenu);
    gsap.delayedCall(0.35, () => queda.play());
  }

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

  // Atalhos para capturas e testes: ?direto pula o portal e a queda
  if (params.has('direto')) {
    $('#portal').remove();
    cena?.letras.pousar();
    liberarMenu();
  }
  // ?cam=x,y,z,ax,ay,az posiciona a câmera à mão (inspeção de detalhes da cena)
  if (cena && params.get('cam')) {
    const [x, y, z, ax, ay, az] = params.get('cam').split(',').map(Number);
    cena.rig.pos.set(x, y, z);
    cena.rig.alvo.set(ax, ay, az);
    cena.focarSombra(cena.rig.alvo.clone().setY(0));
  }
  if (params.has('sem-ui')) {
    for (const s of ['#menu', '#painel', '#som', '#creditos-botao', '#saudacao-bloco', '#portal']) $(s)?.remove();
  }
}

iniciar();
