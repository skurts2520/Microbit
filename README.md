# Microbit — Central de Chamados

Sistema web em **Astro + Tailwind CSS**, publicado na **Cloudflare Workers**, para a Microbit controlar chamados técnicos, clientes, técnicos e impressoras (com número de série e chave PrintWayy).

## Páginas

| Rota | O que faz |
|---|---|
| `/` | **Início**: chamados abertos e fechados, indicadores, busca por OS, cliente ou nº de série |
| `/atendimentos/novo` | **Abrir chamado**: cliente, impressora (busca pelo nº de série), assunto, descrição do problema, prioridade e técnico |
| `/atendimentos/:id` | **Tela do chamado**: problema relatado + "O que o técnico fez para resolver". O técnico salva o relatório e **fecha o chamado** (a solução é obrigatória para fechar). Chamado fechado pode ser reaberto |
| `/cadastros` | Resumo dos cadastros |
| `/cadastros/clientes` | Cadastro de clientes (nome, CPF/CNPJ, telefone, e-mail, endereço) |
| `/cadastros/tecnicos` | Cadastro de técnicos (ativo/inativo) |
| `/cadastros/impressoras` | Cadastro de impressoras (marca, modelo, **nº de série**, **chave PrintWayy**) e **vincular impressora a um cliente pelo nº de série** |

## Como rodar no PC (Windows)

Precisa do [Node.js 22+](https://nodejs.org).

```bash
cd E:\Microbit
npm install
npm run dev        # http://localhost:4321
npm run preview    # simula a Cloudflare localmente (http://localhost:8787)
```

## Publicar na Cloudflare (Workers)

O projeto usa o adaptador `@astrojs/cloudflare` e o arquivo `wrangler.jsonc`.

1. No painel da Cloudflare: **Compute > Workers & Pages > Create application > Import a repository**, escolha o repositório `microbit`.
2. Build command: `npx astro build` · Deploy command: `npx wrangler deploy`
3. Em **Build variables**: `SITE_URL` = endereço do site (ex.: `https://microbit.SEU-USUARIO.workers.dev` ou seu domínio).
4. Depois do primeiro deploy, no Worker: **Settings > Variables and Secrets**, adicione `ADMIN_USER` e `ADMIN_PASSWORD` (tipo *Secret*) para exigir login no painel.
5. **Save and Deploy**. Cada `git push` publica uma nova versão automaticamente.

> ⚠️ **Banco de dados:** na Cloudflare não existe disco permanente. Enquanto o banco **Cloudflare D1** não for ligado, as páginas abrem mas salvar cadastros/chamados mostra o aviso "banco de dados ainda não está configurado". No PC (`npm run dev`) os dados são gravados em `data/db.json`.

## Configuração

Edite **`src/config.ts`** com os dados da empresa (telefone, endereço, horário, serviços, redes sociais). Eles alimentam o SEO e o Schema.org.

## SEO e Schema

- `<title>`, description, canonical, robots, hreflang pt-BR, Open Graph, Twitter Card, meta geo (SEO local)
- `/sitemap.xml` e `/robots.txt` dinâmicos
- JSON-LD em todas as páginas: `ProfessionalService`/`LocalBusiness` (endereço, horário, geo, contato, catálogo de serviços), `WebSite` com `SearchAction`, `WebPage` e `BreadcrumbList`
- Imagem de compartilhamento `public/og-image.png`, favicon, ícone Apple e web manifest
- Páginas de chamados individuais usam `noindex` (dados de clientes). Para tirar todo o painel do Google, use `indexar: false` em `src/config.ts`.
