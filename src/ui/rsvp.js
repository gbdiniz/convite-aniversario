import { gsap } from 'gsap';
import { config } from '../config.js';
import { env, agora } from '../env.js';
import { limparNome } from './personalize.js';

const CHAVE = 'convite-gabriel19-rsvp';
const $ = (s) => document.querySelector(s);

// Mesma normalização do Apps Script: a chave da linha na planilha
export function normalizarNome(nome) {
  return limparNome(nome)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const armazenamento = {
  ler() {
    try {
      return JSON.parse(localStorage.getItem(CHAVE) || 'null');
    } catch {
      return null;
    }
  },
  salvar(v) {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(v));
    } catch {
      /* modo privado: segue sem lembrar */
    }
  },
};

function celebrar(origem) {
  const r = origem.getBoundingClientRect();
  const camada = document.createElement('div');
  camada.setAttribute('aria-hidden', 'true');
  camada.className = 'pointer-events-none fixed inset-0 z-50 overflow-hidden';
  document.body.append(camada);
  const cores = ['#e85d2a', '#b8401a', '#7a2a0e', '#fff4ee', '#0f0f0f']; // família ferrugem + neutros do site
  for (let i = 0; i < 36; i++) {
    const p = document.createElement('span');
    p.className = 'absolute block h-2.5 w-1.5 rounded-[2px]';
    p.style.background = cores[i % cores.length];
    p.style.left = `${r.left + r.width / 2}px`;
    p.style.top = `${r.top + r.height / 2}px`;
    camada.append(p);
    const ang = gsap.utils.random(-Math.PI * 0.95, -Math.PI * 0.05);
    const vel = gsap.utils.random(160, 360);
    gsap
      .timeline()
      .to(p, { x: Math.cos(ang) * vel, y: Math.sin(ang) * vel, rotate: gsap.utils.random(-540, 540), duration: 0.7, ease: 'power3.out' })
      .to(p, { y: `+=${gsap.utils.random(260, 420)}`, autoAlpha: 0, duration: 1.1, ease: 'power1.in' }, '>-0.1');
  }
  gsap.delayedCall(2.2, () => camada.remove());
}

export function montarRsvp({ convidado }) {
  const form = $('#rsvp-form');
  const nome = $('#rsvp-nome');
  const blocoAcomp = $('#rsvp-acompanhantes');
  const saidaQtd = $('#rsvp-qtd');
  const nomes = $('#rsvp-nomes');
  const status = $('#rsvp-status');
  const botao = form.querySelector('button[type="submit"]');
  const rotuloBotao = $('#rsvp-botao');
  const feito = $('#rsvp-feito');
  const feitoTexto = $('#rsvp-feito-texto');
  const max = config.rsvp.maxAcompanhantes;
  let qtd = 0;

  const definirStatus = (texto, tom = '') => {
    status.textContent = texto;
    status.dataset.tom = tom;
  };
  const vai = () => form.elements.vai.value === 'sim';

  if (agora() > new Date(config.rsvp.prazo)) {
    form.dataset.oculto = '';
    $('#rsvp-encerrado').dataset.ativo = '';
    return;
  }

  // Publicado sem VITE_RSVP_URL: avisa que a confirmação abre depois, em vez de deixar o envio falhar
  if (!env.rsvpUrl && !import.meta.env.DEV) {
    form.dataset.oculto = '';
    $('#rsvp-embreve').dataset.ativo = '';
    return;
  }

  function desenharAcompanhantes() {
    saidaQtd.textContent = String(qtd);
    form.querySelector('[data-passo="-1"]').disabled = qtd <= 0;
    form.querySelector('[data-passo="1"]').disabled = qtd >= max;
    const anteriores = [...nomes.querySelectorAll('input')].map((i) => i.value);
    nomes.replaceChildren();
    for (let i = 0; i < qtd; i++) {
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 60;
      input.name = `acompanhante${i + 1}`;
      input.placeholder = `Nome do acompanhante ${i + 1} (opcional)`;
      input.setAttribute('aria-label', `Nome do acompanhante ${i + 1} (opcional)`);
      input.value = anteriores[i] || '';
      input.className =
        'block min-h-11 w-full rounded-md border border-tinta/20 bg-transparent px-4 text-base font-light text-tinta placeholder:text-tinta/40 focus:border-tinta focus:outline-2 focus:outline-offset-2 focus:outline-sienna';
      nomes.append(input);
    }
  }

  function alternarVai() {
    if (vai()) delete blocoAcomp.dataset.oculto;
    else blocoAcomp.dataset.oculto = '';
  }

  function mostrarFeito(r) {
    const extra = r.vai && r.acompanhantes ? ` (+${r.acompanhantes})` : '';
    feitoTexto.textContent = r.vai
      ? `Tá confirmado, ${r.nome.split(' ')[0]}${extra}! Te vejo na areia.`
      : `Resposta registrada: você não vai poder ir. Que pena! Se mudar de ideia, é só alterar.`;
    feito.dataset.ativo = '';
    form.dataset.oculto = '';
  }

  function abrirFormulario(r) {
    delete feito.dataset.ativo;
    delete form.dataset.oculto;
    if (r) {
      nome.value = r.nome;
      form.elements.vai.value = r.vai ? 'sim' : 'nao';
      qtd = r.acompanhantes || 0;
      desenharAcompanhantes();
      (r.nomesAcompanhantes || []).forEach((n, i) => {
        const input = nomes.querySelectorAll('input')[i];
        if (input) input.value = n;
      });
    }
    alternarVai();
    definirStatus('');
    nome.focus();
  }

  // Estado inicial
  if (convidado) nome.value = convidado.nome;
  desenharAcompanhantes();
  alternarVai();
  const salvo = armazenamento.ler();
  if (salvo) mostrarFeito(salvo);

  form.addEventListener('change', (e) => {
    if (e.target.name === 'vai') alternarVai();
  });
  form.addEventListener('click', (e) => {
    const passo = e.target.closest('[data-passo]');
    if (!passo) return;
    qtd = Math.min(max, Math.max(0, qtd + Number(passo.dataset.passo)));
    desenharAcompanhantes();
  });
  $('#rsvp-alterar').addEventListener('click', () => abrirFormulario(armazenamento.ler()));
  nome.addEventListener('input', () => nome.removeAttribute('aria-invalid'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nomeLimpo = limparNome(nome.value);
    if (nomeLimpo.length < 2 || !/\p{L}/u.test(nomeLimpo)) {
      nome.setAttribute('aria-invalid', 'true');
      definirStatus('Escreve seu nome pra eu saber quem é.', 'erro');
      nome.focus();
      return;
    }

    const resposta = {
      nome: nomeLimpo,
      vai: vai(),
      acompanhantes: vai() ? qtd : 0,
      nomesAcompanhantes: vai() ? [...nomes.querySelectorAll('input')].map((i) => limparNome(i.value)) : [],
      site: form.elements.site.value,
      viaLink: Boolean(convidado),
    };

    botao.disabled = true;
    rotuloBotao.textContent = 'Enviando…';
    definirStatus('');
    try {
      let dados;
      if (!env.rsvpUrl && import.meta.env.DEV) {
        // Sem Apps Script configurado em desenvolvimento: simula o envio
        await new Promise((r) => setTimeout(r, 700));
        console.info('[rsvp] modo teste (defina VITE_RSVP_URL):', resposta);
        dados = { ok: true, status: 'simulado' };
      } else {
        if (!env.rsvpUrl) throw new Error('VITE_RSVP_URL não configurada');
        // Sem Content-Type: vai como text/plain e o navegador não faz preflight de CORS
        const r = await fetch(env.rsvpUrl, { method: 'POST', body: JSON.stringify(resposta) });
        dados = await r.json();
      }
      if (!dados.ok) throw new Error(dados.erro || 'falha no servidor');
      const registro = { ...resposta, chave: normalizarNome(nomeLimpo), em: new Date().toISOString() };
      delete registro.site;
      armazenamento.salvar(registro);
      mostrarFeito(registro);
      if (registro.vai) celebrar(feito);
    } catch (erro) {
      console.error('[rsvp]', erro);
      const msg = String(erro.message || '');
      definirStatus(
        msg.includes('prazo')
          ? 'As confirmações já encerraram. Fala direto com o Gabriel!'
          : 'Não deu pra enviar agora. Confere a internet e tenta de novo.',
        'erro',
      );
    } finally {
      botao.disabled = false;
      rotuloBotao.textContent = 'Confirmar presença';
    }
  });
}
