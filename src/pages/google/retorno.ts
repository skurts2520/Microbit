import type { APIRoute } from 'astro';
import { concluirConexao } from '../../lib/drive';
import { ErroValidacao } from '../../lib/db';

const voltar = (tipo: 'ok' | 'erro', msg: string) => `/configuracoes/google-drive?${tipo}=${encodeURIComponent(msg)}`;

// O Google devolve o administrador para cá depois da autorização
export const GET: APIRoute = async ({ locals, cookies, url, redirect }) => {
  if (locals.usuario?.tipo !== 'admin') return redirect('/');
  const estado = cookies.get('google_estado')?.value;
  cookies.delete('google_estado', { path: '/google' });
  if (url.searchParams.get('error')) return redirect(voltar('erro', 'A autorização foi cancelada no Google.'));
  const code = url.searchParams.get('code');
  if (!code || !estado || estado !== url.searchParams.get('state')) return redirect(voltar('erro', 'Não foi possível confirmar a autorização. Tente conectar de novo.'));
  try {
    await concluirConexao(code, url.origin);
  } catch (e) {
    console.error('[drive] falha ao conectar:', String((e as Error)?.message ?? e));
    return redirect(voltar('erro', e instanceof ErroValidacao ? e.message : 'O Google recusou a conexão. Confira o ID e a chave secreta do cliente e o endereço de retorno.'));
  }
  return redirect(voltar('ok', 'Google Drive conectado! As fotos dos chamados já podem ser enviadas.'));
};
