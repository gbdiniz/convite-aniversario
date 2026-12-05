// Todos os dados do convite ficam aqui. Para mudar texto, data ou local, edite só este arquivo.
// Este módulo é puro (sem import.meta): o vite.config.js também o lê para gerar o .ics.
// Valores do deploy (domínio e URL do Apps Script) ficam no .env, lidos em src/env.js.

const enderecoBusca = 'Carioclassico Beach, Ilha 19, Av. Lúcio Costa, Praia da Reserva, Rio de Janeiro';

export const config = {
  aniversariante: {
    nome: 'Gabriel',
    idade: 19,
  },

  evento: {
    titulo: 'Niver do Gabriel · 19',
    // Horário de Brasília (UTC-3, sem horário de verão)
    inicio: '2026-12-06T10:00:00-03:00',
    fim: '2026-12-06T17:00:00-03:00', // usado só no evento de agenda
    dataExtenso: 'Domingo, 6 de dezembro',
    diaSemana: 'Domingo',
    diaMes: '6 de dezembro',
    horaTexto: 'a partir das 10h',
  },

  local: {
    quiosque: 'Carioclassico Beach',
    ponto: 'Ilha 19',
    praia: 'Praia da Reserva',
    endereco: 'Av. Lúcio Costa · Barra da Tijuca',
    enderecoCompleto: enderecoBusca,
    // Troque pelo link exato do quiosque no Google Maps quando tiver
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoBusca)}`,
    wazeUrl: `https://waze.com/ul?q=${encodeURIComponent(enderecoBusca)}&navigate=yes`,
  },

  rsvp: {
    // O mesmo prazo e limite estão em apps-script/Code.gs (validação no servidor)
    prazo: '2026-11-30T23:59:59-03:00',
    prazoTexto: 'segunda, 30/11',
    maxAcompanhantes: 2,
  },

  // Texto do card de estacionamento. Vazio = card escondido.
  estacionamento: '',
};
