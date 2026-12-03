// Hash de senhas com PBKDF2-SHA256 (Web Crypto, disponível na Cloudflare Workers).
// Formato salvo: pbkdf2$<iterações>$<sal base64>$<hash base64>
const ITERACOES = 100_000; // limite máximo aceito pela Cloudflare Workers

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derivar(senha: string, sal: Uint8Array, iteracoes: number) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal as BufferSource, iterations: iteracoes }, chave, 256));
}

// Comparação em tempo constante (não revela onde a senha difere)
export function iguais(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i]! ^ b[i]!;
  return dif === 0;
}

export async function hashSenha(senha: string) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERACOES}$${b64(sal)}$${b64(await derivar(senha, sal, ITERACOES))}`;
}

export async function conferirSenha(senha: string, salvo: string) {
  const [alg, it, sal, hash] = salvo.split('$');
  if (alg !== 'pbkdf2' || !it || !sal || !hash) return false;
  return iguais(await derivar(senha, deB64(sal), Number(it)), deB64(hash));
}

export async function sha256(texto: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const tokenAleatorio = () =>
  [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('');
