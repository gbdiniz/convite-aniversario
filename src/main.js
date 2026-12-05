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
    posicionarAjuda(agora / 1000);
  });

  // ---------- Cards e menu ----------

  function marcarMenu(nome) {
    $$('[data-parada]').forEach((a) => {
      if (a.dataset.parada === nome) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  // Cards entram e saem deslizando: por baixo no celular (folha que sobe) e por trás do
  // menu no desktop (o painel fica à direita dele). Sem fade.
  const ladoDesktop = () => innerWidth >= 1024;
  const foraDaTela = () => (ladoDesktop() ? { xPercent: -115, yPercent: 0 } : { xPercent: 0, yPercent: 125 });
  const cardsAbertos = new Set();

  function esconderElemento(el) {
    gsap.killTweensOf(el);
    gsap.to(el, { ...foraDaTela(), duration: 0.32, ease: 'power2.in', onComplete: () => (el.hidden = true) });
  }

  function mostrarElemento(el, { focar = false } = {}) {
    gsap.killTweensOf(el);
    el.hidden = false;
    el.scrollTop = 0;
    gsap.set(el, { autoAlpha: 1 });
    gsap.fromTo(el, foraDaTela(), { xPercent: 0, yPercent: 0, duration: 0.55, ease: 'power3.out' });
    if (focar) el.focus({ preventScroll: true });
  }

  function esconderCard() {
    for (const card of cardsAbertos) esconderElemento(card);
    cardsAbertos.clear();
    cardVisivel = null;
  }

  function mostrarCard(nome, { manterOutros = false } = {}) {
    const card = $(`[data-card="${nome}"]`);
    if (!card) return;
    if (!manterOutros) {
      for (const outro of cardsAbertos) if (outro !== card) esconderElemento(outro);
      cardsAbertos.clear();
    }
    cardsAbertos.add(card);
    cardVisivel = card;
    mostrarElemento(card, { focar: true });
  }

  // ---------- "?" presos à cena: abrem o card da parada ----------
  // Onde: um "?" acima da placa do quiosque. Comes & bebes: um sobre cada palavra 3D.
  const botoesAjuda = $$('[data-ajuda]');
  const dica = $('#dica-ajuda');
  let ajudaAtiva = null; // nome da parada com "?" visíveis
  const ancorasAjuda = cena && {
    ...cena.palavras.ancoras,
    // acima do centro da placa (1,3 de altura): meia placa + folga do botão
    onde: cena.pontos.placa.clone().setY(cena.pontos.placa.y + 1.25),
  };

  function mostrarAjuda(parada) {
    ajudaAtiva = parada;
    const ativos = botoesAjuda.filter((b) => b.dataset.ajudaParada === parada);
    const inativos = botoesAjuda.filter((b) => !ativos.includes(b));
    botoesAjuda.forEach((b) => b.setAttribute('aria-expanded', 'false'));
    gsap.to(inativos, { autoAlpha: 0, scale: 0.6, duration: 0.2, ease: 'power2.in' });
    if (ativos.length) gsap.to(ativos, { autoAlpha: 1, scale: 1, duration: 0.35, ease: 'back.out(2)', stagger: 0.08 });
    if (parada) mostrarElemento(dica);
    else if (!dica.hidden) esconderElemento(dica);
  }

  botoesAjuda.forEach((botao) => {
    botao.addEventListener('click', () => {
      const nome = botao.dataset.ajuda;
      const aberto = botao.getAttribute('aria-expanded') === 'true';
      botoesAjuda.forEach((b) => b.setAttribute('aria-expanded', 'false'));
      if (aberto) {
        esconderCard();
        mostrarElemento(dica);
        return;
      }
      botao.setAttribute('aria-expanded', 'true');
      if (!dica.hidden) esconderElemento(dica);
      mostrarCard(nome);
    });
  });

  // os "?" acompanham as âncoras 3D na tela, com um leve flutuar. A posição vai pelo próprio
  // GSAP (x/y): misturar a propriedade CSS translate com a escala animada pelo GSAP faz ele zerá-la.
  const moverAjuda = botoesAjuda.map((b) => ({ x: gsap.quickSetter(b, 'x', 'px'), y: gsap.quickSetter(b, 'y', 'px') }));
  function posicionarAjuda(t) {
    if (!ajudaAtiva || !cena) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    botoesAjuda.forEach((botao, i) => {
      if (botao.dataset.ajudaParada !== ajudaAtiva) return;
      const p = ancorasAjuda[botao.dataset.ajuda].clone().project(cena.camera);
      if (p.z > 1) return;
      moverAjuda[i].x(((p.x + 1) / 2) * w - 24);
      moverAjuda[i].y(((1 - p.y) / 2) * h - 24 + Math.sin(t * 2.2 + i * 1.7) * 4);
    });
  }

  function mostrarSaudacao(visivel) {
    gsap.to('#saudacao-bloco', { autoAlpha: visivel ? 1 : 0, y: visivel ? 0 : -10, duration: visivel ? 0.6 : 0.25, ease: 'power2.out' });
  }

  // Chegou na parada (fim do voo da câmera)
  function chegou(nome) {
    if (!menuPronto) return;
    if (nome === 'inicio') mostrarSaudacao(true);
    else if (nome === 'onde' && cena) {
      // a placa é a protagonista: o card só abre pelo "?"
      gsap.delayedCall(0.2, () => tour?.atual === 'onde' && mostrarAjuda('onde'));
    } else if (nome === 'comes') {
      if (cena) {
        if (reduzido) cena.palavras.pousar();
        else cena.palavras.mostrar();
        gsap.delayedCall(0.9, () => tour?.atual === 'comes' && mostrarAjuda('comes'));
      } else {
        // sem 3D não há palavras na cena: os dois cards aparecem juntos
        mostrarCard('churrasco');
        mostrarCard('bebidas', { manterOutros: true });
      }
    } else mostrarCard(nome);
  }

  function navegar(nome) {
    if (!menuPronto) return;
    marcarMenu(nome);
    esconderCard();
    if (ajudaAtiva || !dica.hidden) mostrarAjuda(null);
    if (nome !== 'comes') cena?.palavras.esconder();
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
