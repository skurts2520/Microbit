import type { APIRoute } from 'astro';
import { buscarFoto, abrirArquivo } from '../../lib/fotos';
import { buscarAtendimento } from '../../lib/db';

// Entrega a foto só para quem pode ver o chamado: admin vê todas; técnico só as dos chamados dele.
export const GET: APIRoute = async ({ params, locals }) => {
  const u = locals.usuario;
  if (!u) return new Response('Não autorizado', { status: 401 });
  const foto = await buscarFoto(params.id ?? '');
  if (!foto) return new Response('Foto não encontrada', { status: 404 });
  if (u.tipo === 'tecnico') {
    const a = await buscarAtendimento(foto.atendimentoId);
    if (!a || a.tecnicoId !== u.tecnicoId) return new Response('Foto não encontrada', { status: 404 });
  }
  const arq = await abrirArquivo(foto.chave);
  if (!arq) return new Response('Arquivo não encontrado', { status: 404 });
  return new Response(arq.body, {
    headers: {
      'Content-Type': foto.tipo,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
