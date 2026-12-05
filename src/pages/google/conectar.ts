import type { APIRoute } from 'astro';
import { credenciaisConfiguradas, urlAutorizacao } from '../../lib/drive';
import { tokenAleatorio } from '../../lib/senha';

// Leva o administrador para a tela de autorização do Google
export const GET: APIRoute = ({ locals, cookies, url, redirect }) => {
  if (locals.usuario?.tipo !== 'admin') return redirect('/');
  if (!credenciaisConfiguradas()) return redirect('/configuracoes/google-drive');
  const estado = tokenAleatorio();
  cookies.set('google_estado', estado, { path: '/google', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: 600 });
  return redirect(urlAutorizacao(url.origin, estado));
};
