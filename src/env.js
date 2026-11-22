// Valores que mudam por deploy (veja .env.example)
export const env = {
  rsvpUrl: import.meta.env.VITE_RSVP_URL || '',
  siteUrl: (import.meta.env.VITE_SITE_URL || '').replace(/\/$/, ''),
};

// Em desenvolvimento, ?agora=2026-12-01T10:00 simula outra data (para testar o prazo encerrado).
export function agora() {
  if (import.meta.env.DEV) {
    const simulado = new URLSearchParams(location.search).get('agora');
    if (simulado) return new Date(simulado);
  }
  return new Date();
}
