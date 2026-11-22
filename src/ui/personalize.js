// Link personalizado: ?nome=João%20Silva. O valor só vai para textContent/value, nunca para HTML.
export function limparNome(bruto) {
  return String(bruto || '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

export function lerConvidado(busca = location.search) {
  const nome = limparNome(new URLSearchParams(busca).get('nome'));
  if (!nome) return null;
  return { nome, primeiro: nome.split(' ')[0] };
}
