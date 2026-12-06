# Manual do Pedro: acessos e como continuar o projeto

Pedro, este é o guia de como você acessa cada serviço e de como as atualizações chegam ao site no ar.

## O que mudou (dezembro de 2026)

| Antes | Agora |
|---|---|
| Site e Api na **Vercel** (`fantasy500.vercel.app`) | Site no **Cloudflare Pages** e Api no **Render**, os dois grátis e sem cartão. O banco continua no **Supabase** |
| Publicação pelo GitHub Actions com token da Vercel | **Render e Cloudflare publicam sozinhos** a cada merge na `main`. O Actions só confere (testes, build, lint) |
| Só o dono da conta da Vercel podia fazer o merge que publica | **Qualquer um de nós pode fazer o merge** |
| O site consultava a Api a cada 10–15 s, sempre | Consulta rápido só com rodada acontecendo, e a Api guarda as respostas públicas por 30 s |
| Servidor desligado = telas com erro | Tela **"O servidor está acordando"** com cronômetro, que some sozinha quando a Api responde |

Por que saímos da Vercel: a conta grátis foi pausada em 04/12/2026 por passar da cota de memória (detalhes em
[DEPLOY.md](DEPLOY.md)).

---

## 1. Seus acessos

| Serviço | Para quê | Como você entra |
|---|---|---|
| **GitHub** (`opedroasa/commander-500`) | código, Pull Requests | você é o dono |
| **Render** | Api: publicações, logs, variáveis | conta de quem criou o serviço; o dono pode convidar você em **Workspace Settings → Members** |
| **Cloudflare Pages** | site: publicações e prévias de cada branch | conta de quem criou; o dono convida em **Manage Account → Members** |
| **Supabase** | banco e fotos (tabelas, SQL, backup) | o Murilo te convida para a organização: aceite o e-mail **"You have been invited..."** |
| **Site no ar** | endereço do Cloudflare (ex.: `https://fantasy500.pages.dev`) | seu login em **Admin → Administradores** continua o mesmo (os dados não mudaram) |

### O que só você pode fazer (dono do repositório)

1. **Liberar o Render e o Cloudflare para ler o repositório.** Se, ao criar os serviços, o repositório não aparecer:
   GitHub → seu avatar → **Settings → Applications → Installed GitHub Apps** → **Render** (e **Cloudflare Workers and Pages**)
   → **Configure** → em *Repository access*, inclua `commander-500` → **Save**.
2. **Variável `ENDERECO_API`** (para a rotina que mantém o Supabase acordado): repositório → **Settings → Secrets and
   variables → Actions → Variables → New repository variable** → `ENDERECO_API` = endereço da Api no Render.
3. Os segredos antigos `VERCEL_TOKEN`, `VERCEL_ORG_ID` e `VERCEL_PROJECT_ID` não são mais usados: pode apagar
   (Settings → Secrets and variables → Actions).

---

## 2. Preparar o seu computador (uma vez)

1. Instale o que está em **Pré-requisitos** no [guia de desenvolvimento](DESENVOLVIMENTO.md). No Visual Studio
   Installer, marque **Desenvolvimento para ASP.NET e Web** e **Desenvolvimento de Node.js**.
2. Atualize o código:

   ```bash
   git switch develop
   ```

   ```bash
   git pull
   ```

   ```bash
   dotnet tool restore
   ```

3. Abra o **Docker Desktop**, abra `Commander500.sln` e aperte **F5** (projeto `Commander500.Api`, perfil **http**).

---

## 3. Como uma atualização vai do código até o site

```
feature/xxx ──PR──► develop ──PR──► main ──► Render (Api, se mudou src/) + Cloudflare (site) publicam sozinhos
```

1. Crie a branch a partir da `develop`: `git switch -c feature/nome-curto` (ou `fix/...` para correção).
2. Faça as mudanças, rode `dotnet test` e `npm run build --prefix web`, faça commit e `git push -u origin feature/nome-curto`.
3. Abra o **Pull Request** para a `develop`. A conferência **"Testes e build"** roda sozinha no PR: **verde** = pode
   fazer o merge.
4. Para publicar: PR **`develop → main`** → merge (**Create a merge commit**).
5. Acompanhe: Render → serviço → **Events** (Api, ~5–10 min) e Cloudflare → projeto → **Deployments** (site, ~2 min).
6. Confira o endereço da Api com `/saude` → `{"situacao":"ok"}` e dê uma olhada no site.

### Mudanças no banco (migrations)

Quando uma entidade muda, o PR traz uma migration em `src/Commander500.Infraestrutura/Dados/Migracoes/`. **Ela é
aplicada no Supabase sozinha** quando a Api nova liga. Antes de aprovar, confira se ela não apaga colunas ou tabelas
com dados que importam.

### Desfazer uma publicação

- **No GitHub:** abra o PR que entrou → **Revert** → gera outro PR que desfaz → merge.
- **Na hora:** Render → serviço → **Events** → publicação anterior → **Rollback**; Cloudflare → **Deployments** →
  publicação anterior → **⋯ → Rollback to this deployment**.
- Nenhum dos dois desfaz uma migration que já rodou no banco.

---

## 4. Banco de produção (Supabase)

- **Ver dados:** Supabase → projeto `commander500` → **Table Editor**.
- **Rodar SQL:** **SQL Editor**. Cuidado: ali não tem "desfazer".
- **Projeto pausado:** 7 dias sem nenhum acesso pausam o projeto no plano grátis. Abra o painel e clique em **Restore**.
- **Backup manual** (antes de mudanças grandes): exporte as tabelas em CSV pelo Table Editor ou use o `pg_dump`.
- **Senha do banco:** só na variável `ConnectionStrings__Padrao` do Render e num gerenciador de senhas. Se vazar:
  Supabase → **Project Settings → Database → Reset database password** e atualize a variável no Render.

---

## 5. Regras combinadas

- **Nunca commitar direto na `main`** (ela publica). Sempre branch + PR, e a `main` só recebe PR da `develop`.
- **Nunca colocar senha, token ou connection string no código.** Eles ficam nas variáveis do Render e do Cloudflare.
- Regras de negócio em `src/Commander500.Dominio/Regras` com teste em `tests/`; nomes em português (ver [CLAUDE.md](../CLAUDE.md)).
- Detalhes técnicos da publicação e limites do plano grátis: [DEPLOY.md](DEPLOY.md).
