// Recebe as confirmações do convite e grava na planilha onde este script está vinculado.
// Uma linha por pessoa: quem responde de novo com o mesmo nome atualiza a própria linha.
// Prazo e limite repetem src/config.js (rsvp.prazo e rsvp.maxAcompanhantes): mude nos dois.

const PRAZO = new Date('2026-11-30T23:59:59-03:00');
const MAX_ACOMPANHANTES = 2;
const ABA = 'Confirmações';
const CABECALHO = ['Chave', 'Nome', 'Vai', 'Acompanhantes', 'Nomes dos acompanhantes', 'Via link', 'Respondeu em', 'Atualizou em'];

function doPost(e) {
  try {
    const dados = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // Honeypot: robô preencheu o campo escondido. Finge que deu certo e não grava.
    if (dados.site) return responder({ ok: true, status: 'ignorado' });
    if (new Date() > PRAZO) return responder({ ok: false, erro: 'prazo encerrado' });

    const nome = limparNome(dados.nome);
    if (nome.length < 2) return responder({ ok: false, erro: 'nome inválido' });

    const vai = dados.vai === true;
    const acompanhantes = vai ? Math.max(0, Math.min(MAX_ACOMPANHANTES, Math.floor(Number(dados.acompanhantes) || 0))) : 0;
    const nomesAcomp = vai && Array.isArray(dados.nomesAcompanhantes)
      ? dados.nomesAcompanhantes.slice(0, acompanhantes).map(limparNome).filter(String)
      : [];

    const trava = LockService.getScriptLock();
    trava.waitLock(10000);
    try {
      const aba = obterAba();
      const chave = normalizarNome(nome);
      const agora = new Date();
      const linhas = aba.getLastRow() > 1 ? aba.getRange(2, 1, aba.getLastRow() - 1, 1).getValues() : [];
      const indice = linhas.findIndex((l) => l[0] === chave);

      if (indice === -1) {
        aba.appendRow([chave, nome, vai ? 'Sim' : 'Não', acompanhantes, nomesAcomp.join(', '), dados.viaLink ? 'Sim' : 'Não', agora, agora]);
        return responder({ ok: true, status: 'novo' });
      }
      const linha = indice + 2;
      aba.getRange(linha, 2, 1, 5).setValues([[nome, vai ? 'Sim' : 'Não', acompanhantes, nomesAcomp.join(', '), dados.viaLink ? 'Sim' : 'Não']]);
      aba.getRange(linha, 8).setValue(agora);
      return responder({ ok: true, status: 'atualizado' });
    } finally {
      trava.releaseLock();
    }
  } catch (erro) {
    console.error(erro);
    return responder({ ok: false, erro: 'falha no servidor' });
  }
}

// Abrir a URL /exec no navegador só confirma que o Web App está no ar.
function doGet() {
  return responder({ ok: true, status: 'no ar' });
}

function obterAba() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  let aba = planilha.getSheetByName(ABA);
  if (!aba) {
    aba = planilha.insertSheet(ABA);
    aba.appendRow(CABECALHO);
    aba.setFrozenRows(1);
    aba.getRange(1, 1, 1, CABECALHO.length).setFontWeight('bold');
    aba.hideColumns(1);
  }
  return aba;
}

// Mesmas regras de src/ui/personalize.js (limparNome) e src/ui/rsvp.js (normalizarNome)
function limparNome(bruto) {
  return String(bruto || '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

function normalizarNome(nome) {
  return limparNome(nome)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function responder(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}
