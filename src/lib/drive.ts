// Google Drive como armazenamento das fotos dos chamados.
//
// Como funciona:
//  - Na Cloudflare ficam só GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (credencial OAuth criada no Google Cloud).
//  - O administrador clica em "Conectar Google Drive" (Configurações › Google Drive) e autoriza a conta Google uma vez.
//    O "refresh token" recebido fica guardado no banco D1 (tabela config).
//  - O sistema usa a permissão "drive.file": só enxerga os arquivos que ele mesmo criou. Ele cria a pasta
//    "Microbit - Fotos dos chamados" no Drive e coloca as fotos lá dentro.
import { getSecret } from 'astro:env/server';
import { um, exec, ErroValidacao } from './db';

const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
const NOME_PASTA = 'Microbit - Fotos dos chamados';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

// ---------- Configuração guardada no D1 ----------
const lerConfig = async (chave: string) => String((await um('SELECT valor FROM config WHERE chave = ?', chave))?.valor ?? '');
const gravarConfig = (chave: string, valor: string) =>
  exec('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', chave, valor);
const apagarConfig = (...chaves: string[]) => exec(`DELETE FROM config WHERE chave IN (${chaves.map(() => '?').join(',')})`, ...chaves);

export const credenciaisConfiguradas = () => !!(getSecret('GOOGLE_CLIENT_ID') && getSecret('GOOGLE_CLIENT_SECRET'));

export async function statusDrive() {
  const configurado = credenciaisConfiguradas();
  const conectado = configurado && !!(await lerConfig('google_refresh_token'));
  return { configurado, conectado, conta: conectado ? await lerConfig('google_conta') : '', pastaId: conectado ? await lerConfig('google_pasta_id') : '' };
}

export const driveAtivo = async () => credenciaisConfiguradas() && !!(await lerConfig('google_refresh_token'));

// ---------- Autorização (OAuth) ----------
export const urlRetorno = (origem: string) => new URL('/google/retorno', origem).toString();

export function urlAutorizacao(origem: string, estado: string) {
  const p = new URLSearchParams({
    client_id: getSecret('GOOGLE_CLIENT_ID') ?? '',
    redirect_uri: urlRetorno(origem),
    response_type: 'code',
    scope: `${ESCOPO} openid email`,
    access_type: 'offline',
    prompt: 'consent', // garante que o Google devolve o refresh token
    include_granted_scopes: 'true',
    state: estado,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function pedirToken(corpo: Record<string, string>) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: getSecret('GOOGLE_CLIENT_ID') ?? '', client_secret: getSecret('GOOGLE_CLIENT_SECRET') ?? '', ...corpo }),
  });
  const j = (await r.json().catch(() => ({}))) as Record<string, any>;
  if (!r.ok) {
    if (j.error === 'invalid_grant') throw new ErroValidacao('A autorização do Google Drive expirou ou foi removida. Reconecte em Configurações › Google Drive.');
    throw new Error(`Google OAuth ${r.status}: ${j.error ?? ''} ${j.error_description ?? ''}`);
  }
  return j;
}

// Troca o "code" do retorno do Google pelo refresh token e guarda tudo
export async function concluirConexao(code: string, origem: string) {
  const j = await pedirToken({ grant_type: 'authorization_code', code, redirect_uri: urlRetorno(origem) });
  if (!j.refresh_token) throw new ErroValidacao('O Google não devolveu a autorização permanente. Tente conectar de novo.');
  let conta = '';
  try {
    conta = JSON.parse(atob(String(j.id_token).split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))).email ?? '';
  } catch {}
  await gravarConfig('google_refresh_token', j.refresh_token);
  await gravarConfig('google_conta', conta);
  await apagarConfig('google_pasta_id'); // a pasta é (re)criada no primeiro envio
  tokenCache = { valor: j.access_token, expira: Date.now() + (Number(j.expires_in) - 120) * 1000 };
}

export async function desconectar() {
  const rt = await lerConfig('google_refresh_token');
  if (rt) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(rt)}`, { method: 'POST' }).catch(() => {});
  await apagarConfig('google_refresh_token', 'google_conta', 'google_pasta_id');
  tokenCache = null;
}

// ---------- Token de acesso (vale ~1 h; guardado em memória) ----------
let tokenCache: { valor: string; expira: number } | null = null;

async function tokenAcesso() {
  if (tokenCache && tokenCache.expira > Date.now()) return tokenCache.valor;
  const rt = await lerConfig('google_refresh_token');
  if (!rt || !credenciaisConfiguradas()) throw new ErroValidacao('O Google Drive não está conectado. Conecte em Configurações › Google Drive.');
  const j = await pedirToken({ grant_type: 'refresh_token', refresh_token: rt });
  tokenCache = { valor: j.access_token, expira: Date.now() + (Number(j.expires_in) - 120) * 1000 };
  return tokenCache.valor;
}

async function google(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${await tokenAcesso()}` } });
  if (r.status === 401) tokenCache = null;
  return r;
}

// ---------- Pasta e arquivos ----------
async function pastaFotos() {
  const salva = await lerConfig('google_pasta_id');
  if (salva) {
    const r = await google(`${API}/files/${salva}?fields=id,trashed`);
    if (r.ok && !((await r.json()) as { trashed?: boolean }).trashed) return salva;
  }
  const r = await google(`${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: NOME_PASTA, mimeType: 'application/vnd.google-apps.folder' }),
  });
  if (!r.ok) throw new Error(`Drive: falha ao criar pasta (${r.status}) ${await r.text()}`);
  const id = ((await r.json()) as { id: string }).id;
  await gravarConfig('google_pasta_id', id);
  return id;
}

// Envia um arquivo para a pasta das fotos e devolve o id dele no Drive
export async function enviarArquivo(nome: string, tipo: string, dados: ArrayBuffer) {
  const pasta = await pastaFotos();
  const limite = `microbit${crypto.randomUUID().replace(/-/g, '')}`;
  const corpo = new Blob([
    `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
    JSON.stringify({ name: nome, parents: [pasta] }),
    `\r\n--${limite}\r\nContent-Type: ${tipo}\r\n\r\n`,
    dados,
    `\r\n--${limite}--`,
  ]);
  const r = await google(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
    body: corpo,
  });
  if (!r.ok) {
    const txt = await r.text();
    if (r.status === 403 && /storageQuotaExceeded/i.test(txt)) throw new ErroValidacao('O Google Drive está sem espaço. Libere espaço na conta Google para enviar fotos.');
    throw new Error(`Drive: falha no envio (${r.status}) ${txt.slice(0, 300)}`);
  }
  return ((await r.json()) as { id: string }).id;
}

export async function baixarArquivo(id: string) {
  const r = await google(`${API}/files/${encodeURIComponent(id)}?alt=media`);
  return r.ok ? r : null;
}

export async function apagarArquivo(id: string) {
  const r = await google(`${API}/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!r.ok && r.status !== 404) console.warn('[drive] falha ao apagar', id, r.status);
}
