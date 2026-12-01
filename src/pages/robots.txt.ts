import type { APIRoute } from 'astro';
import { EMPRESA } from '../config';

export const GET: APIRoute = ({ site, url }) => {
  const base = site ?? new URL(url.origin);
  const regras = EMPRESA.indexar ? 'Allow: /\nDisallow: /api/' : 'Disallow: /';
  const body = `User-agent: *\n${regras}\n\nSitemap: ${new URL('/sitemap.xml', base)}\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
