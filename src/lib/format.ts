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
