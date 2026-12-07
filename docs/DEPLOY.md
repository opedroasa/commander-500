# Publicação – Commander 500

Tudo no plano gratuito, **sem cartão de crédito**:

| Parte | Serviço | Arquivo |
|---|---|---|
| Site (React) | **Cloudflare Pages** | [`web/public/_redirects`](../web/public/_redirects), [`web/public/_headers`](../web/public/_headers) |
| Api (.NET 9 em container Docker) | **Render** (Web Service grátis) | [`render.yaml`](../render.yaml), [`src/Dockerfile`](../src/Dockerfile) |
| Banco PostgreSQL e fotos | **Supabase** | — |
| Manter a Api ligada | **cron-job.org** (ping a cada 10 min) | — |
| Conferência de cada PR/merge | **GitHub Actions** | [`.github/workflows/publicar.yml`](../.github/workflows/publicar.yml) |

```
navegador ──► https://fantasy500.pages.dev  (site, Cloudflare)
                 └─ chamadas /api ──► https://commander500-api.onrender.com  (Api, Render) ──► Supabase (banco + fotos)
```

Site e Api ficam em **endereços diferentes**: o site sabe o endereço da Api pela variável `VITE_API_URL` (no build do
Cloudflare) e a Api só aceita o site pela variável `Cors__OrigensPermitidas` (no Render).

Ordem: **Supabase (já pronto) → Render → Cloudflare Pages → ligar os dois → manter acordado**.

> **Por que saímos da Vercel (05/12/2026):** no plano grátis da Vercel a Api passou da cota de memória (360 GB-hora/mês)
> e a conta foi pausada. A Api ficava ligada ~12 h por dia, porque o site consultava a cada 10–15 s. O Render grátis dá
> 750 h/mês de servidor (dá para ficar ligado o mês todo) e não cobra sem cartão. Os arquivos da Vercel
> (`vercel.json` e `.vercelignore`) foram removidos do repositório em 07/12/2026.

---

## 1. Supabase (banco e fotos) — já está pronto

O projeto `commander500` (região São Paulo) continua igual: banco, RLS e o bucket `fotos`. Para a Api precisamos de:

- **Connection string** (vai em `ConnectionStrings__Padrao` no Render). Use o **Transaction pooler** (porta **6543**),
  feito para servidores que ligam e desligam; a versão do EF Core do projeto trava as migrations dentro da transação,
  o que funciona nesse modo:

  ```
  Host=aws-1-sa-east-1.pooler.supabase.com;Port=6543;Database=postgres;Username=postgres.zduclzhcdivazxhfkrmr;Password=SUA_SENHA_DO_BANCO;SSL Mode=Require;Maximum Pool Size=5;No Reset On Close=true
  ```

  Esqueceu a senha? Supabase → **Project Settings → Database → Reset database password**.
- **Secret key** (vai em `Fotos__SupabaseChave`): Supabase → **Project Settings → API Keys → Secret keys** (`sb_secret_…`).
  Não é a *publishable key*.

> **Plano grátis do Supabase:** pausa o projeto depois de 7 dias sem nenhum acesso. A rotina
> [`manter-supabase-acordado.yml`](../.github/workflows/manter-supabase-acordado.yml) consulta o banco pela Api duas vezes
> por semana. Se mesmo assim pausar: painel do Supabase → projeto → **Restore** (grátis, ~1 min, nenhum dado se perde).

---

## 2. Render (Api)

1. Crie a conta em <https://render.com> (**Get Started** → entre com o GitHub). **Não** cadastre cartão: sem cartão o
   Render nunca cobra; no pior caso ele suspende o serviço até o mês seguinte.
2. **New → Blueprint** → escolha o repositório `opedroasa/commander-500`.
   - O repositório é do Pedro: se ele não aparecer na lista, o Pedro precisa liberar o acesso do Render ao repositório
     (GitHub → **Settings → Applications → Render → Configure** → incluir `commander-500`).
3. O Render lê o [`render.yaml`](../render.yaml) e mostra o serviço **commander500-api** (Docker, plano **Free**, região
   **Virginia**, saúde em `/saude`). Preencha as variáveis que ele pedir:

   | Variável | Valor |
   |---|---|
   | `ConnectionStrings__Padrao` | a connection string do passo 1 |
   | `Cors__OrigensPermitidas` | por enquanto `*`; troque no passo 4 pelo endereço do site |
   | `Fotos__SupabaseChave` | a secret key do Supabase |

   Já vêm preenchidas pelo `render.yaml`: `ASPNETCORE_ENVIRONMENT=Production`, `Jwt__Chave` (gerada pelo Render),
   `Fotos__SupabaseUrl`, `Semente__DadosDemonstracao=false`, `Swagger__Habilitado=true`. A porta (`PORT`) o próprio
   Render informa e a Api já usa.
4. **Apply**. A primeira publicação leva uns 5 a 10 minutos (o Render monta a imagem Docker). Confira:
   - `https://commander500-api.onrender.com/saude` → `{"situacao":"ok"}`
   - `https://commander500-api.onrender.com/swagger` → documentação da Api

   O endereço real aparece no topo do serviço no painel (se o nome já existir, o Render acrescenta letras).

> Os administradores e todos os dados continuam no Supabase: ninguém precisa se cadastrar de novo. Como a `Jwt__Chave`
> é nova, quem estava logado no admin entra de novo uma vez.

---

## 3. Cloudflare Pages (site)

1. Crie a conta em <https://dash.cloudflare.com/sign-up> (grátis, sem cartão).
2. **Workers & Pages → Create → Pages → Connect to Git** → GitHub → escolha `opedroasa/commander-500`
   (mesma observação do Render: se não aparecer, o Pedro libera o acesso do app *Cloudflare Workers and Pages* ao repositório).
3. Configure:

   | Campo | Valor |
   |---|---|
   | Project name | `fantasy500` (vira `https://fantasy500.pages.dev`, se estiver livre) |
   | Production branch | `main` |
   | Framework preset | `Vite` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | `web` |
   | Environment variables | `VITE_API_URL` = endereço da Api do passo 2 (sem barra no final); `NODE_VERSION` = `22` |

4. **Save and Deploy** (~2 min). O arquivo [`_redirects`](../web/public/_redirects) faz links como `/ao-vivo` e
   `/jogadores/3` funcionarem ao recarregar, e o [`_headers`](../web/public/_headers) deixa os arquivos do site em cache.

> `VITE_API_URL` é gravada no site durante o build. Se o endereço da Api mudar: Cloudflare → projeto → **Settings →
> Variables** → corrigir → **Deployments → ⋯ → Retry deployment**.

---

## 4. Ligar os dois (CORS)

No Render → serviço `commander500-api` → **Environment** → `Cors__OrigensPermitidas` = endereço do site, sem barra no
final (ex.: `https://fantasy500.pages.dev`) → **Save, rebuild and deploy**. Para mais de um endereço (domínio próprio,
por exemplo), separe por vírgula.

Teste: abra o site, navegue e entre no admin. Erro de CORS no console do navegador (F12) = endereço diferente do que
está nessa variável.

---

## 5. Manter a Api acordada

O Render grátis **desliga a Api depois de 15 minutos sem acesso** e leva ~1 minuto para ligar de novo. Enquanto isso o
site mostra a tela "O servidor está acordando", com um cronômetro, e volta sozinho quando a Api responde.

Para quase nunca acontecer, um ping grátis a cada 10 minutos (cabe nas 750 h grátis: um mês tem no máximo 744 h):

1. Crie a conta em <https://cron-job.org> (grátis).
2. **Create cronjob**: URL `https://commander500-api.onrender.com/saude`, **Every 10 minutes** → **Create**.
   (O `/saude` não consulta o banco: o ping não gasta nada do Supabase.)
3. No GitHub (dono do repositório): **Settings → Secrets and variables → Actions → Variables → New repository variable**
   `ENDERECO_API` = endereço da Api, para a rotina do Supabase usar o endereço certo (sem ela, usa
   `https://commander500-api.onrender.com`).

> **Não use o GitHub Actions para esse ping de 10 min:** em repositório privado cada execução gasta pelo menos 1 minuto
> da cota grátis (2.000 min/mês) e o ping gastaria ~4.300.

---

## 6. Publicação automática

Depois do primeiro deploy, **todo merge na `main` publica sozinho**:

- **Render** refaz a Api quando o merge muda algo em `src/` (filtro no `render.yaml`).
- **Cloudflare Pages** refaz o site a cada merge na `main` (e cria um endereço de prévia para cada branch).
- O GitHub Actions ([`publicar.yml`](../.github/workflows/publicar.yml)) roda `dotnet test`, build e lint em todo PR e
  merge. **Vermelho no PR = não faça o merge.**

Diferente da Vercel grátis, Render e Cloudflare publicam a partir do repositório, sem conferir quem é o autor do commit:
o Pedro e o Murilo podem fazer merge. (Se algum dia uma publicação for recusada por isso, veja o motivo nos
**Events** do Render ou nos **Deployments** do Cloudflare.)

---

## 7. Limites do plano grátis (para acompanhar)

| Serviço | Limite | Se passar |
|---|---|---|
| Render | 750 h de servidor por mês (a conta toda) | suspende os serviços grátis até o mês seguinte |
| Render | 5 GB de tráfego de saída por mês (hoje usamos bem menos) | sem cartão: suspende até o mês seguinte |
| Render | 500 min de build por mês (cada publicação da Api leva ~5–8 min) | builds param até o mês seguinte |
| Render | 512 MB e 0,1 CPU: a Api fica mais lenta que na Vercel | — |
| Cloudflare Pages | 500 builds por mês; acessos ao site ilimitados | builds param até o mês seguinte |
| Supabase | 500 MB de banco, 1 GB de fotos; pausa após 7 dias sem uso | — |

Painéis: Render → **Billing / Usage**; Cloudflare → **Workers & Pages → fantasy500 → Metrics**.

### O que já foi feito para gastar menos

- O site consulta o "Ao vivo" a cada 20 s **só com rodada sorteada ou em andamento**; sem rodada, a cada 5 min.
  Com a aba escondida (celular bloqueado), não consulta.
- Os dados públicos ficam 1 minuto guardados no navegador, e a Api guarda as respostas públicas por 30 s
  ([`CachePublico.cs`](../src/Commander500.Api/Comum/CachePublico.cs)); qualquer alteração do admin limpa esse cache na hora.

---

## Primeiro acesso, dados de exemplo e administradores

- **Cadastrar, excluir e trocar senha de administradores:** no site, **Admin → Administradores**. Ninguém exclui o
  próprio acesso e o último administrador não pode ser excluído.
- `Admin__Email` / `Admin__Senha` só valem para criar o **primeiro** administrador (banco sem nenhum). Com o banco atual
  não são necessárias. **Todo mundo perdeu a senha?** Supabase → SQL Editor: `delete from "Administradores";` →
  Render → **Environment** → criar `Admin__Email` e `Admin__Senha` → **Save, rebuild and deploy**.
- **Tirar dados de exemplo** (só se um dia for criada temporada de demonstração): com `Semente__DadosDemonstracao=false`,
  rode no SQL Editor do Supabase:

  ```sql
  truncate table "Cadeiras", "Mesas", "Participacoes", "Rodadas", "Etapas",
                 "DecksComandantes", "Decks", "Jogadores", "Comandantes", "Temporadas"
    restart identity cascade;
  ```

- **Logs da Api:** Render → serviço → **Logs**. Toda mudança de variável no Render pede **Save, rebuild and deploy**.

## Fotos do top (Supabase Storage)

O lojista sobe a foto do top de cada etapa e da temporada (Admin → Rodadas → **Foto**; Admin → Temporadas → **Foto**).
O site reduz a foto para ~300 KB antes de enviar. O bucket `fotos` (público, até 5 MB, JPG/PNG/WEBP) já existe; a Api
precisa de `Fotos__SupabaseUrl` e `Fotos__SupabaseChave`. Sem elas, a Api guarda as fotos numa pasta local que some a
cada publicação (só serve em desenvolvimento).

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Site fica na tela "O servidor está acordando" por mais de 2–3 min | Api caiu: Render → **Logs**. Confira a connection string, a `Jwt__Chave` e se o Supabase está pausado (Restore) |
| Erro de CORS no console do navegador | `Cors__OrigensPermitidas` no Render diferente do endereço do site (sem barra no final) |
| Site abre mas nada carrega, sem tela de espera | `VITE_API_URL` errada no Cloudflare: corrigir e refazer o deploy do site |
| Rota como `/ao-vivo` dá 404 ao recarregar | o `_redirects` não foi publicado: confira o Root directory `web` no Cloudflare |
| `Tenant or user not found` nos logs | o usuário precisa ser `postgres.<ref>` (com o ref do projeto) no pooler |
| Login retorna 401 | e-mail ou senha errados (o e-mail é comparado em minúsculas). Outro admin troca a senha em **Admin → Administradores** |
| Serviço "Suspended" no Render | acabaram as horas ou o tráfego grátis do mês: volta no dia 1º |
