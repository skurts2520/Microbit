import type { APIRoute } from 'astro';
import { buscarFoto, abrirArquivo } from '../../lib/fotos';
import { buscarAtendimento } from '../../lib/db';

// Cache da Cloudflare (CDN). Só funciona em domínio próprio — em *.workers.dev a Cloudflare ignora o cache.
const cacheCdn = () => (globalThis as { caches?: { default?: Cache } }).caches?.default;
export const chaveCache = (id: string) => `https://cache-fotos.interno/fotos/${id}`;

const UM_MES = 60 * 60 * 24 * 30;
const cabecalhos = (tipo: string) => ({
  'Content-Type': tipo,
  'Cache-Control': `private, max-age=${UM_MES}, immutable`, // o navegador guarda por 30 dias
  'X-Content-Type-Options': 'nosniff',
});

// Entrega a foto só para quem pode ver o chamado: admin vê todas; técnico só as dos chamados dele.
// A foto fica no Google Drive; a Cloudflare guarda uma cópia no cache para não buscar no Google toda vez.
export const GET: APIRoute = async ({ params, locals }) => {
  const u = locals.usuario;
  if (!u) return new Response('Não autorizado', { status: 401 });
  const foto = await buscarFoto(params.id ?? '');
  if (!foto) return new Response('Foto não encontrada', { status: 404 });
  if (u.tipo === 'tecnico') {
    const a = await buscarAtendimento(foto.atendimentoId);
    if (!a || a.tecnicoId !== u.tecnicoId) return new Response('Foto não encontrada', { status: 404 });
  }

  // 1) Tenta o cache da Cloudflare (a permissão já foi conferida acima)
  const cache = cacheCdn();
  const chave = chaveCache(foto.id);
  try {
    const salvo = await cache?.match(chave);
    if (salvo) return new Response(salvo.body, { headers: { ...cabecalhos(foto.tipo), 'X-Foto-Origem': 'cdn' } });
  } catch {}

  // 2) Busca no Google Drive
  const arq = await abrirArquivo(foto.chave);
  if (!arq) return new Response('Arquivo não encontrado no Google Drive', { status: 404 });
  const dados = await arq.arrayBuffer();

  // 3) Guarda no cache da Cloudflare para as próximas vezes
  try {
    await cache?.put(chave, new Response(dados, { headers: { 'Content-Type': foto.tipo, 'Cache-Control': `public, max-age=${UM_MES}` } }));
  } catch {}

  return new Response(dados, { headers: { ...cabecalhos(foto.tipo), 'X-Foto-Origem': 'drive' } });
};
