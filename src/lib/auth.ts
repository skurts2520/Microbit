// Login do sistema: dois perfis.
//  - admin:   usuário e senha definidos nas variáveis ADMIN_USER / ADMIN_PASSWORD do Worker. Acessa tudo.
//  - tecnico: usuário e senha definidos pelo admin no cadastro do técnico. Só vê e finaliza os chamados dele.
import type { AstroCookies } from 'astro';
import { getSecret } from 'astro:env/server';
import { um, exec } from './db';
import { conferirSenha, iguais, sha256, tokenAleatorio, hashSenha } from './senha';

export interface Usuario {
  tipo: 'admin' | 'tecnico';
  nome: string;
  tecnicoId: string; // '' para o admin
}

export const COOKIE = 'microbit_sessao';
const DURACAO_DIAS = 7;
const MAX_FALHAS = 5; // tentativas erradas seguidas…
const BLOQUEIO_MIN = 15; // …bloqueiam o login por 15 minutos

export const adminConfigurado = () => !!(getSecret('ADMIN_USER') && getSecret('ADMIN_PASSWORD'));

// Hash fixo usado quando o usuário não existe (o tempo de resposta fica igual)
let hashFalso = ''; // texto já calculado (nunca guardar a promessa entre visitas)

async function bloqueado(chave: string) {
  const r = await um('SELECT falhas, ultima_em FROM tentativas_login WHERE chave = ?', chave);
  if (!r || r.falhas < MAX_FALHAS) return false;
  const passou = (Date.now() - new Date(r.ultima_em).getTime()) / 60000;
  if (passou >= BLOQUEIO_MIN) {
    await exec('DELETE FROM tentativas_login WHERE chave = ?', chave);
    return false;
  }
  return true;
}

const registrarFalha = (chave: string) =>
  exec(
    `INSERT INTO tentativas_login (chave, falhas, ultima_em) VALUES (?, 1, ?)
     ON CONFLICT(chave) DO UPDATE SET falhas = falhas + 1, ultima_em = excluded.ultima_em`,
    chave, new Date().toISOString(),
  );

// Confere usuário e senha. Devolve o perfil ou uma mensagem de erro.
export async function autenticar(usuario: string, senha: string, ip: string): Promise<Usuario | string> {
  usuario = usuario.trim();
  if (!usuario || !senha) return 'Informe usuário e senha.';
  const chave = `${ip}|${usuario.toLowerCase()}`;
  if (await bloqueado(chave)) return `Muitas tentativas erradas. Aguarde ${BLOQUEIO_MIN} minutos e tente de novo.`;

  const adminUser = getSecret('ADMIN_USER');
  const adminPass = getSecret('ADMIN_PASSWORD');
  if (adminUser && adminPass && usuario === adminUser) {
    const ok = iguais(
      new TextEncoder().encode(await sha256(senha)),
      new TextEncoder().encode(await sha256(adminPass)),
    );
    if (ok) {
      await exec('DELETE FROM tentativas_login WHERE chave = ?', chave);
      return { tipo: 'admin', nome: 'Administrador', tecnicoId: '' };
    }
  } else {
    const t = await um("SELECT id, nome, ativo, senha_hash FROM tecnicos WHERE usuario = ? AND usuario <> ''", usuario.toLowerCase());
    if (!t?.senha_hash && !hashFalso) hashFalso = await hashSenha('senha-inexistente');
    const ok = await conferirSenha(senha, t?.senha_hash || hashFalso);
    if (t && ok) {
      if (!t.ativo) return 'Seu acesso está desativado. Fale com o administrador.';
      await exec('DELETE FROM tentativas_login WHERE chave = ?', chave);
      return { tipo: 'tecnico', nome: t.nome, tecnicoId: t.id };
    }
  }
  await registrarFalha(chave);
  return 'Usuário ou senha incorretos.';
}

export async function iniciarSessao(cookies: AstroCookies, u: Usuario, https: boolean) {
  const token = tokenAleatorio();
  const agora = new Date();
  const expira = new Date(agora.getTime() + DURACAO_DIAS * 86400000);
  await exec('DELETE FROM sessoes WHERE expira_em < ?', agora.toISOString()); // limpeza das vencidas
  await exec(
    'INSERT INTO sessoes (token_hash, tipo, tecnico_id, criado_em, expira_em) VALUES (?,?,?,?,?)',
    await sha256(token), u.tipo, u.tecnicoId, agora.toISOString(), expira.toISOString(),
  );
  cookies.set(COOKIE, token, { path: '/', httpOnly: true, secure: https, sameSite: 'lax', expires: expira });
}

// Lê o cookie e devolve quem está logado (ou undefined)
export async function usuarioDaSessao(cookies: AstroCookies): Promise<Usuario | undefined> {
  const token = cookies.get(COOKIE)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return undefined;
  const s = await um(
    `SELECT s.tipo, s.tecnico_id, s.expira_em, t.nome, t.ativo, t.usuario
       FROM sessoes s LEFT JOIN tecnicos t ON t.id = s.tecnico_id
      WHERE s.token_hash = ?`,
    await sha256(token),
  );
  if (!s || s.expira_em < new Date().toISOString()) return undefined;
  if (s.tipo === 'admin') return adminConfigurado() ? { tipo: 'admin', nome: 'Administrador', tecnicoId: '' } : undefined;
  if (s.tipo === 'tecnico' && s.nome && s.ativo && s.usuario) return { tipo: 'tecnico', nome: s.nome, tecnicoId: s.tecnico_id };
  return undefined;
}

export async function encerrarSessao(cookies: AstroCookies) {
  const token = cookies.get(COOKIE)?.value;
  if (token) await exec('DELETE FROM sessoes WHERE token_hash = ?', await sha256(token));
  cookies.delete(COOKIE, { path: '/' });
}
