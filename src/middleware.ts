import { defineMiddleware } from 'astro:middleware';
import { usuarioDaSessao, COOKIE, type Usuario } from './lib/auth';

// Controle de acesso:
//  - sem login → só a tela /login e os arquivos públicos
//  - técnico   → só a área /tecnico (seus chamados) e /sair
//  - admin     → todo o sistema
const PUBLICAS = ['/login', '/privacidade', '/robots.txt', '/sitemap.xml', '/favicon.svg', '/logo.svg', '/og-image.png', '/apple-touch-icon.png', '/site.webmanifest'];
const AREA_TECNICO = (p: string) => p === '/tecnico' || p.startsWith('/tecnico/') || p.startsWith('/fotos/') || p === '/sair';

// Lê a sessão sem nunca derrubar o site: se o banco falhar, tenta mais uma vez
// e, se ainda falhar, trata como "não logado" (a pessoa cai na tela de login).
async function lerSessao(cookies: Parameters<typeof usuarioDaSessao>[0]): Promise<Usuario | undefined> {
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    try {
      return await usuarioDaSessao(cookies);
    } catch (e) {
      console.error(`[sessao] falha ao ler sessão (tentativa ${tentativa}):`, String((e as Error)?.message ?? e));
      if (tentativa === 1) await new Promise((r) => setTimeout(r, 300));
    }
  }
  return undefined;
}

// Página amigável no lugar do "Esta página não está funcionando"
const paginaErro = () =>
  new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Microbit — tente novamente</title>
<style>body{font-family:system-ui,sans-serif;background:#0b1b2b;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;padding:1rem;text-align:center}a{display:inline-block;margin-top:1rem;padding:.8rem 1.4rem;border-radius:.6rem;background:#2f80ed;color:#fff;text-decoration:none;font-weight:600}</style></head>
<body><div><h1>Ops, algo deu errado</h1><p>O sistema teve uma falha momentânea. Tente de novo em alguns segundos.</p><a href="/">Tentar novamente</a></div></body></html>`,
    { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );

export const onRequest = defineMiddleware(async (ctx, next) => {
  const caminho = ctx.url.pathname.replace(/\/+$/, '') || '/';
  if (caminho.startsWith('/_astro/') || caminho.startsWith('/_image')) return next();

  const usuario = await lerSessao(ctx.cookies);
  ctx.locals.usuario = usuario;

  // Cookie antigo/inválido: apaga para não ficar "preso" no navegador
  if (!usuario && ctx.cookies.has(COOKIE)) ctx.cookies.delete(COOKIE, { path: '/' });

  if (caminho === '/login' && usuario) return ctx.redirect(usuario.tipo === 'admin' ? '/' : '/tecnico');

  if (!PUBLICAS.includes(caminho)) {
    if (!usuario) {
      if (ctx.request.method !== 'GET') return new Response('Sessão expirada. Entre novamente.', { status: 401 });
      const volta = caminho === '/' ? '' : `?volta=${encodeURIComponent(ctx.url.pathname + ctx.url.search)}`;
      return ctx.redirect(`/login${volta}`);
    }
    if (usuario.tipo === 'tecnico' && !AREA_TECNICO(caminho)) return ctx.redirect('/tecnico');
    if (usuario.tipo === 'admin' && caminho.startsWith('/tecnico')) return ctx.redirect('/');
  }

  let resp: Response;
  try {
    resp = await next();
  } catch (e) {
    console.error(`[erro] ${ctx.request.method} ${caminho}:`, String((e as Error)?.message ?? e), (e as Error)?.stack);
    return paginaErro();
  }
  // Páginas internas: não guardar em cache nem abrir dentro de outros sites
  if ((usuario || caminho === '/login') && !caminho.startsWith('/fotos/')) {
    resp.headers.set('Cache-Control', 'no-store');
    resp.headers.set('X-Frame-Options', 'DENY');
    resp.headers.set('Referrer-Policy', 'same-origin');
  }
  return resp;
});
