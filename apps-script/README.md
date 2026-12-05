# Confirmação de presença (Google Apps Script)

O formulário do convite envia um POST com JSON para um Web App do Apps Script, que grava na planilha.

## Publicar

1. Crie uma planilha no Google Sheets (ex.: "Niver Gabriel 19 · Confirmações").
2. Na planilha: **Extensões → Apps Script**. Apague o conteúdo de `Code.gs` e cole o deste arquivo. Salve.
3. **Implantar → Nova implantação** → tipo **App da Web**:
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
4. Autorize o acesso à planilha quando o Google pedir (ele avisa que o app não foi verificado: **Avançado → Acessar**).
5. Copie a URL que termina em `/exec`. Abrir essa URL no navegador deve mostrar `{"ok":true,"status":"no ar"}`.
6. Coloque a URL em `VITE_RSVP_URL` no `.env` e publique o site de novo (`npm run build` e envio do `dist/`).

A aba **Confirmações** é criada no primeiro envio. A coluna A (chave do nome normalizado) fica oculta: é por ela que uma nova resposta da mesma pessoa atualiza a linha em vez de duplicar.

## Alterar o script depois

Edite o código e vá em **Implantar → Gerenciar implantações → editar (lápis) → Versão: Nova versão**. Assim a URL `/exec` continua a mesma. Uma "Nova implantação" gera outra URL.

## Regras repetidas no site

`PRAZO` e `MAX_ACOMPANHANTES` repetem `rsvp.prazo` e `rsvp.maxAcompanhantes` de `src/config.js`. Mude nos dois lugares.
