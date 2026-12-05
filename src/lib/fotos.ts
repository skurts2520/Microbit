// Fotos dos chamados: o arquivo vai para o Cloudflare R2 (binding "FOTOS") e o D1 guarda o registro.
// As fotos são opcionais. Se o R2 ainda não estiver configurado, o sistema funciona normalmente, só sem fotos.
import { env } from 'cloudflare:workers';
import { todos, um, exec, ErroValidacao } from './db';
import type { Usuario } from './auth';

// Só o que usamos do R2 (evita depender dos tipos completos da Cloudflare)
interface ObjetoR2 { body: ReadableStream; httpMetadata?: { contentType?: string } }
interface BucketR2 {
  put(chave: string, dados: ArrayBuffer, opcoes?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(chave: string): Promise<ObjetoR2 | null>;
  delete(chaves: string | string[]): Promise<void>;
}

export interface Foto {
  id: string;
  atendimentoId: string;
  chave: string;
  tipo: string;
  tamanho: number;
  etapa: 'abertura' | 'servico';
  autorTipo: 'admin' | 'tecnico';
  autorNome: string;
  tecnicoId: string;
  criadoEm: string;
}

export const MAX_FOTOS_POR_ENVIO = 10;
const MAX_BYTES = 8 * 1024 * 1024; // o navegador já reduz a foto; isto é só um teto de segurança
// Trava contra cobrança: o R2 é grátis até 10 GB na conta inteira (Microbit + Maximos).
// Cada sistema usa no máximo 4,5 GB → 9 GB no total, com folga. Passou disso, novas fotos são recusadas.
export const LIMITE_BYTES = 4.5 * 1024 ** 3;
export const espacoUsado = async () => Number((await um('SELECT COALESCE(SUM(tamanho), 0) AS t FROM fotos'))?.t ?? 0);
export const formatarTamanho = (b: number) =>
  b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2).replace('.', ',')} GB` : `${Math.max(0, Math.round(b / 1024 ** 2))} MB`;
const TIPOS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const bucket = () => (env as { FOTOS?: BucketR2 }).FOTOS;
export const fotosAtivas = () => !!bucket();

const rFoto = (r: Record<string, any>): Foto => ({
  id: r.id, atendimentoId: r.atendimento_id, chave: r.chave, tipo: r.tipo, tamanho: r.tamanho,
  etapa: r.etapa, autorTipo: r.autor_tipo, autorNome: r.autor_nome, tecnicoId: r.tecnico_id, criadoEm: r.criado_em,
});

export async function listarFotos(atendimentoId: string): Promise<Foto[]> {
  if (!fotosAtivas()) return [];
  return (await todos('SELECT * FROM fotos WHERE atendimento_id = ? ORDER BY criado_em', atendimentoId)).map(rFoto);
}

export const buscarFoto = async (id: string) => {
  const r = await um('SELECT * FROM fotos WHERE id = ?', id);
  return r && rFoto(r);
};

// Pega os arquivos do campo "fotos" do formulário (ignora o campo vazio)
export const arquivosDoForm = (f: FormData) =>
  f.getAll('fotos').filter((v): v is File => typeof v === 'object' && v !== null && 'arrayBuffer' in v && (v as File).size > 0);

// Salva as fotos de um chamado. Fotos são opcionais: sem arquivos, não faz nada.
export async function salvarFotos(atendimentoId: string, arquivos: File[], autor: Usuario, etapa: Foto['etapa']) {
  if (!arquivos.length) return 0;
  const b = bucket();
  if (!b) throw new ErroValidacao('O envio de fotos ainda não foi configurado (R2). O chamado foi salvo sem as fotos.');
  if (arquivos.length > MAX_FOTOS_POR_ENVIO) throw new ErroValidacao(`Envie no máximo ${MAX_FOTOS_POR_ENVIO} fotos por vez.`);
  for (const a of arquivos) {
    if (!TIPOS[a.type]) throw new ErroValidacao(`"${a.name}" não é uma imagem aceita (use JPG, PNG ou WEBP).`);
    if (a.size > MAX_BYTES) throw new ErroValidacao(`A imagem "${a.name}" é grande demais (máx. 8 MB).`);
  }
  const novos = arquivos.reduce((t, a) => t + a.size, 0);
  if ((await espacoUsado()) + novos > LIMITE_BYTES)
    throw new ErroValidacao(`O espaço para fotos chegou ao limite de ${formatarTamanho(LIMITE_BYTES)} (para não gerar cobrança no R2). Apague fotos antigas para liberar espaço.`);
  for (const a of arquivos) {
    const id = crypto.randomUUID();
    const chave = `chamados/${atendimentoId}/${id}.${TIPOS[a.type]}`;
    await b.put(chave, await a.arrayBuffer(), { httpMetadata: { contentType: a.type } });
    await exec(
      'INSERT INTO fotos (id, atendimento_id, chave, tipo, tamanho, etapa, autor_tipo, autor_nome, tecnico_id, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, atendimentoId, chave, a.type, a.size, etapa, autor.tipo, autor.nome, autor.tecnicoId, new Date().toISOString(),
    );
  }
  return arquivos.length;
}

export async function apagarFoto(id: string) {
  const foto = await buscarFoto(id);
  if (!foto) return;
  await bucket()?.delete(foto.chave);
  await exec('DELETE FROM fotos WHERE id = ?', id);
}

// Usado ao excluir um chamado
export async function apagarFotosDoChamado(atendimentoId: string) {
  if (!fotosAtivas()) return;
  const fotos = await listarFotos(atendimentoId);
  if (fotos.length) await bucket()!.delete(fotos.map((f) => f.chave));
  await exec('DELETE FROM fotos WHERE atendimento_id = ?', atendimentoId);
}

// Abre o arquivo da foto no R2 (para a rota /fotos/[id])
export const abrirArquivo = async (chave: string) => (await bucket()?.get(chave)) ?? null;
