import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { config } from './src/config.js';
import { gerarIcs } from './src/ui/calendar.js';

// Gera /niver-gabriel.ics a partir do config: arquivo estático funciona melhor no iPhone
// do que um .ics criado em Blob no navegador.
function arquivoAgenda() {
  const nome = 'niver-gabriel.ics';
  return {
    name: 'convite-agenda-ics',
    configureServer(server) {
      server.middlewares.use(`/${nome}`, (_req, res) => {
        res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
        res.end(gerarIcs(config));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: nome, source: gerarIcs(config) });
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), arquivoAgenda()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        links: resolve(import.meta.dirname, 'links.html'),
      },
    },
  },
});
