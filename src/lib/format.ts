const tz = 'America/Sao_Paulo';

export const dataHora = (iso: string) =>
  iso
    ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: tz }).format(new Date(iso))
    : '—';

export const data = (iso: string) =>
  iso ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: tz }).format(new Date(iso)) : '—';

export function tempoDecorrido(desde: string, ate?: string) {
  const ms = (ate ? new Date(ate) : new Date()).getTime() - new Date(desde).getTime();
  const min = Math.max(0, Math.floor(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min`;
  const d = Math.floor(h / 24);
  return `${d} dia${d > 1 ? 's' : ''} ${h % 24} h`;
}

export const numeroOS = (n: number) => `OS-${String(n).padStart(5, '0')}`;

export const PRIORIDADE_ROTULO: Record<string, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  urgente: 'Urgente',
};

// Mostra a chave longa do PrintWayy abreviada: início…fim
export const chaveCurta = (k: string) => (k.length > 22 ? `${k.slice(0, 10)}…${k.slice(-8)}` : k);

export const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

// Link do WhatsApp (wa.me) com mensagem pronta. Aceita telefone com DDD em qualquer formato.
// Sem o código do país, assume Brasil (55). Devolve '' se o número não parecer válido.
export function linkWhatsApp(telefone: string, texto: string) {
  let n = telefone.replace(/\D/g, '');
  if (n.startsWith('0')) n = n.replace(/^0+/, '');
  if (n.length === 10 || n.length === 11) n = `55${n}`;
  if (n.length < 12 || n.length > 13) return '';
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

// Telefone no padrão (00) 00000-0000 — celular — ou (00) 0000-0000 — fixo.
// Aceita qualquer forma de digitar: 47999998888, 47 99999-8888, +55 47 99999 8888…
// Devolve '' se não tiver 10 ou 11 dígitos (DDD + número).
export function formatarTelefone(v: string) {
  let n = v.replace(/\D/g, '');
  if ((n.length === 12 || n.length === 13) && n.startsWith('55')) n = n.slice(2);
  if (n.length > 11 && n.startsWith('0')) n = n.replace(/^0+/, '');
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return '';
}
