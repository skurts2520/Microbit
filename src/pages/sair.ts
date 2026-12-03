import type { APIRoute } from 'astro';
import { encerrarSessao } from '../lib/auth';

export const POST: APIRoute = async ({ cookies, redirect }) => {
  await encerrarSessao(cookies);
  return redirect('/login');
};

export const GET: APIRoute = ({ redirect, locals }) => redirect(locals.usuario?.tipo === 'tecnico' ? '/tecnico' : '/');
