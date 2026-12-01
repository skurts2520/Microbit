# Microbit — Central de Chamados

Sistema web em **Astro + Tailwind CSS** para a Microbit controlar chamados técnicos, clientes, técnicos e impressoras (com número de série e chave PrintWayy).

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

## Como rodar (Windows)

Precisa do [Node.js 20+](https://nodejs.org).

```bash
cd E:\Microbit
npm install
npm run dev        # desenvolvimento: http://localhost:4321
```

Produção:

```bash
npm run build
npm start          # sobe o servidor em http://localhost:4321
```

Os dados ficam em `data/db.json` (criado automaticamente). Faça backup desse arquivo.

## Configuração

1. Edite **`src/config.ts`** com os dados reais da empresa (telefone, endereço, horário, serviços, redes sociais). Eles alimentam o SEO e o Schema.org.
2. Copie `.env.example` para `.env` e ajuste:
   - `SITE_URL` — domínio real (canonical, sitemap, Open Graph, Schema).
   - `ADMIN_USER` / `ADMIN_PASSWORD` — ativa login no painel (recomendado se for publicar na internet).
   - `DATA_DIR` — pasta do banco de dados.

## SEO e Schema

- `<title>`, description, canonical, robots, hreflang pt-BR, Open Graph, Twitter Card, meta geo (SEO local)
- `/sitemap.xml` e `/robots.txt` dinâmicos
- JSON-LD em todas as páginas: `ProfessionalService`/`LocalBusiness` (endereço, horário, geo, contato, catálogo de serviços), `WebSite` com `SearchAction`, `WebPage` e `BreadcrumbList`
- Imagem de compartilhamento `public/og-image.png`, favicon, ícone Apple e web manifest
- Páginas de chamados individuais usam `noindex` (dados de clientes). Para tirar todo o painel do Google, use `indexar: false` em `src/config.ts`.
