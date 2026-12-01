import { defineMiddleware } from 'astro:middleware';
import { getSecret } from 'astro:env/server';

// Login opcional (HTTP Basic) para proteger o painel.
// Ative definindo ADMIN_USER e ADMIN_PASSWORD no ambiente.
const PUBLICAS = ['/robots.txt', '/sitemap.xml', '/favicon.svg', '/logo.svg', '/og-image.png', '/apple-touch-icon.png', '/site.webmanifest'];

export const onRequest = defineMiddleware(async (ctx, next) => {
  // Na Cloudflare: Settings > Variables and Secrets do Worker
  const user = getSecret('ADMIN_USER');
  const pass = getSecret('ADMIN_PASSWORD');
  if (!user || !pass || PUBLICAS.includes(ctx.url.pathname)) return next();

  const auth = ctx.request.headers.get('authorization') || '';
  if (auth.startsWith('Basic ')) {
    const [u, ...p] = new TextDecoder().decode(Uint8Array.from(atob(auth.slice(6)), (c) => c.charCodeAt(0))).split(':');
    if (u === user && p.join(':') === pass) return next();
  }
  return new Response('Acesso restrito', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Microbit", charset="UTF-8"' },
  });
});
