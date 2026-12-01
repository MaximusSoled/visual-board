# Deploy no Cloudflare Pages + D1 + R2

Guia rápido em 5 passos para publicar o **Visual Board** com sincronização em **Cloudflare D1** e armazenamento de mídias (VSLs, snapshots e criativos) em **Cloudflare R2**.

---

## Passo 1 — Criar o banco Cloudflare D1
No diretório `visual-board/`, autentique no Wrangler (se necessário) e crie o banco D1:

```bash
npx wrangler d1 create visual-board-db
```

Copie o `database_id` retornado no terminal, descomente o bloco `[[d1_databases]]` em `wrangler.toml` e substitua `YOUR_D1_DATABASE_ID` pelo ID real.

---

## Passo 2 — Aplicar o `schema.sql` no D1
Execute o schema para criar a tabela `workspace_snapshots` no banco remoto:

```bash
npx wrangler d1 execute visual-board-db --remote --file=./schema.sql
```

---

## Passo 3 — Criar o bucket R2 e configurar a Public URL
1. No painel da Cloudflare (**R2 Object Storage**), crie um bucket (ex.: `visual-board-media`) ou via CLI:
   ```bash
   npx wrangler r2 bucket create visual-board-media
   ```
2. Nas configurações do bucket, ative o acesso público (**R2.dev subdomain** ou **Custom Domain**) e anote a URL pública (ex.: `https://pub-xxxx.r2.dev`).
3. Em **Manage R2 API Tokens**, gere um token com permissão de leitura/escrita no bucket para obter `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` e `R2_SECRET_ACCESS_KEY`.
4. No servidor local de captura (`server/capture-server.mjs`), configure as credenciais enviando um `POST /api/capture/config` (salva em `server/r2-config.json`, já no `.gitignore`) ou definindo as variáveis de ambiente (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`).

---

## Passo 4 — Gerar o build de produção
Gere o bundle estático em `dist/`:

```bash
npm run build
```

---

## Passo 5 — Fazer deploy no Cloudflare Pages
Publique a pasta `dist` (a Pages Function `functions/api/sync.ts` será publicada automaticamente em `/api/sync`):

```bash
npx wrangler pages deploy dist --project-name=visual-board
```

> **Dica:** Se estiver fazendo o primeiro deploy pelo painel do Cloudflare Pages, lembre-se de vincular o banco D1 `visual-board-db` com o nome de binding `DB` em **Settings → Functions → D1 database bindings**.
