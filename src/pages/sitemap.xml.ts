import type { APIRoute } from 'astro';

const PAGINAS = [
  { url: '/', freq: 'hourly', prioridade: '1.0' },
  { url: '/atendimentos/novo', freq: 'monthly', prioridade: '0.8' },
  { url: '/cadastros', freq: 'monthly', prioridade: '0.7' },
  { url: '/cadastros/clientes', freq: 'daily', prioridade: '0.7' },
  { url: '/cadastros/tecnicos', freq: 'weekly', prioridade: '0.6' },
  { url: '/cadastros/impressoras', freq: 'daily', prioridade: '0.7' },
];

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
