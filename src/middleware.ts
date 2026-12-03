import { defineMiddleware } from 'astro:middleware';
import { usuarioDaSessao } from './lib/auth';

// Controle de acesso:
//  - sem login → só a tela /login e os arquivos públicos
//  - técnico   → só a área /tecnico (seus chamados) e /sair
//  - admin     → todo o sistema
const PUBLICAS = ['/login', '/robots.txt', '/sitemap.xml', '/favicon.svg', '/logo.svg', '/og-image.png', '/apple-touch-icon.png', '/site.webmanifest'];
const AREA_TECNICO = (p: string) => p === '/tecnico' || p.startsWith('/tecnico/') || p === '/sair';

export const onRequest = defineMiddleware(async (ctx, next) => {
  const caminho = ctx.url.pathname.replace(/\/+$/, '') || '/';
  if (caminho.startsWith('/_astro/') || caminho.startsWith('/_image')) return next();

  const usuario = await usuarioDaSessao(ctx.cookies);
  ctx.locals.usuario = usuario;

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

  const resp = await next();
  // Páginas internas: não guardar em cache nem abrir dentro de outros sites
  if (usuario || caminho === '/login') {
    resp.headers.set('Cache-Control', 'no-store');
    resp.headers.set('X-Frame-Options', 'DENY');
    resp.headers.set('Referrer-Policy', 'same-origin');
  }
  return resp;
});
