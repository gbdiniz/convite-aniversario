// Evento de agenda: link do Google Agenda e arquivo .ics (gerado no build pelo vite.config.js).

// 2026-12-06T11:00:00-03:00 -> 20261206T140000Z
export function paraUtcCompacto(iso) {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function descricao(config) {
  return [
    `Churrasco de aniversário do ${config.aniversariante.nome} (${config.aniversariante.idade} anos).`,
    `Local: ${config.local.quiosque} · ${config.local.ponto}, ${config.local.praia}.`,
    'O churrasco é por conta do aniversariante. Bebidas só do quiosque: compra lá e consome lá.',
  ].join('\n');
}

export function linkGoogleAgenda(config) {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: config.evento.titulo,
    dates: `${paraUtcCompacto(config.evento.inicio)}/${paraUtcCompacto(config.evento.fim)}`,
    details: descricao(config),
    location: config.local.enderecoCompleto,
    ctz: 'America/Sao_Paulo',
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

const escaparIcs = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

// Quebra linhas longas (RFC 5545: até 75 octetos por linha)
function dobrar(linha) {
  const bytes = new TextEncoder().encode(linha);
  if (bytes.length <= 75) return linha;
  const partes = [];
  let atual = '';
  let tamanho = 0;
  for (const ch of linha) {
    const t = new TextEncoder().encode(ch).length;
    if (tamanho + t > (partes.length ? 74 : 75)) {
      partes.push(atual);
      atual = '';
      tamanho = 0;
    }
    atual += ch;
    tamanho += t;
  }
  partes.push(atual);
  return partes.join('\r\n ');
}

export function gerarIcs(config, carimbo = new Date()) {
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Convite Gabriel 19//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:niver-${config.aniversariante.nome.toLowerCase()}-${config.aniversariante.idade}-${paraUtcCompacto(config.evento.inicio)}@convite`,
    `DTSTAMP:${paraUtcCompacto(carimbo.toISOString())}`,
    `DTSTART:${paraUtcCompacto(config.evento.inicio)}`,
    `DTEND:${paraUtcCompacto(config.evento.fim)}`,
    `SUMMARY:${escaparIcs(config.evento.titulo)}`,
    `LOCATION:${escaparIcs(config.local.enderecoCompleto)}`,
    `DESCRIPTION:${escaparIcs(descricao(config))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Amanhã tem churrasco na praia!',
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return linhas.map(dobrar).join('\r\n') + '\r\n';
}
