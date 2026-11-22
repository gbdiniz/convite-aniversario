import './styles.css';
import '@fontsource-variable/oswald';
import '@fontsource-variable/inter';
import { config } from './config.js';
import { env } from './env.js';
import { limparNome } from './ui/personalize.js';

const $ = (s) => document.querySelector(s);
const CHAVE = 'convite-gabriel19-links';

const nomes = $('#nomes');
const mensagem = $('#mensagem');
const base = $('#base');
const lista = $('#lista');

const padrao = {
  nomes: '',
  mensagem: `Fala, {nome}! Vai rolar o churrasco do meu niver de ${config.aniversariante.idade} na ${config.local.praia}, ${config.evento.dataExtenso.toLowerCase()}. Abre o convite e confirma presença: {link}`,
  base: env.siteUrl || location.origin,
};

function carregar() {
  try {
    return { ...padrao, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') };
  } catch {
    return padrao;
  }
}
function salvar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ nomes: nomes.value, mensagem: mensagem.value, base: base.value }));
  } catch {
    /* sem armazenamento */
  }
}

function linkPara(nome) {
  const url = new URL(base.value.trim() || location.origin);
  url.searchParams.set('nome', nome);
  return url.toString();
}

async function copiar(texto, botao) {
  try {
    await navigator.clipboard.writeText(texto);
    const original = botao.textContent;
    botao.textContent = 'Copiado!';
    setTimeout(() => (botao.textContent = original), 1400);
  } catch {
    prompt('Copie o texto:', texto);
  }
}

function botao(rotulo, primario) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = rotulo;
  b.className = primario
    ? 'inline-flex min-h-11 items-center rounded-xl bg-ferrugem px-4 text-sm font-medium text-papel transition-colors duration-300 hover:bg-tinta focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-sienna'
    : 'inline-flex min-h-11 items-center rounded-xl border border-tinta/25 px-4 text-sm font-medium transition-colors duration-300 hover:bg-tinta hover:text-papel focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-sienna';
  return b;
}

function desenhar() {
  salvar();
  lista.replaceChildren();
  const pessoas = [...new Set(nomes.value.split('\n').map(limparNome).filter(Boolean))];
  for (const nome of pessoas) {
    let link;
    try {
      link = linkPara(nome);
    } catch {
      return;
    }
    const texto = mensagem.value.replaceAll('{nome}', nome.split(' ')[0]).replaceAll('{link}', link);
    const li = document.createElement('li');
    li.className = 'rounded-card border border-tinta/10 p-5';
    const titulo = document.createElement('p');
    titulo.className = 'font-display text-2xl leading-none font-bold uppercase';
    titulo.textContent = nome;
    const url = document.createElement('p');
    url.className = 'mt-2 break-all text-sm text-tinta/60';
    url.textContent = link;
    const acoes = document.createElement('div');
    acoes.className = 'mt-3 flex flex-wrap gap-2';
    const bMsg = botao('Copiar mensagem', true);
    bMsg.addEventListener('click', () => copiar(texto, bMsg));
    const bLink = botao('Copiar link', false);
    bLink.addEventListener('click', () => copiar(link, bLink));
    const zap = document.createElement('a');
    zap.href = `https://wa.me/?text=${encodeURIComponent(texto)}`;
    zap.target = '_blank';
    zap.rel = 'noopener';
    zap.textContent = 'Abrir no WhatsApp';
    zap.className = botao('', false).className;
    acoes.append(bMsg, bLink, zap);
    li.append(titulo, url, acoes);
    lista.append(li);
  }
}

const inicial = carregar();
nomes.value = inicial.nomes;
mensagem.value = inicial.mensagem;
base.value = inicial.base;
for (const el of [nomes, mensagem, base]) el.addEventListener('input', desenhar);
desenhar();
