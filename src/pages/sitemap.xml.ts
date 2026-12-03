import type { APIRoute } from 'astro';

// Com o login, a única página pública é a tela de entrada
const PAGINAS = [{ url: '/login', freq: 'monthly', prioridade: '1.0' }];

export const GET: APIRoute = ({ site, url }) => {
  const base = site ?? new URL(url.origin);
  const hoje = new Date().toISOString().slice(0, 10);
  const itens = PAGINAS.map(
    (p) =>
      `  <url>\n    <loc>${new URL(p.url, base)}</loc>\n    <lastmod>${hoje}</lastmod>\n    <changefreq>${p.freq}</changefreq>\n    <priority>${p.prioridade}</priority>\n  </url>`,
  ).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${itens}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
