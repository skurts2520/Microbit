// Fotos dos chamados: o arquivo vai para o Google Drive (lib/drive.ts) e o D1 guarda o registro.
// As fotos são opcionais. Se o Google Drive não estiver conectado, o sistema funciona normalmente, só sem fotos.
import { todos, um, exec, buscarAtendimento, ErroValidacao } from './db';
import { driveAtivo, enviarArquivo, baixarArquivo, apagarArquivo } from './drive';
import { numeroOS } from './format';
import type { Usuario } from './auth';

export interface Foto {
  id: string;
  atendimentoId: string;
  chave: string; // id do arquivo no Google Drive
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
const TIPOS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// Limite de espaço usado pelas fotos: 15 GB = tudo o que o Google Drive grátis oferece (o Google não cobra;
// se o Drive encher antes — o espaço é dividido com o Gmail e o Google Fotos — o sistema avisa que está sem espaço).
export const LIMITE_BYTES = 15 * 1024 ** 3;
export const espacoUsado = async () => Number((await um('SELECT COALESCE(SUM(tamanho), 0) AS t FROM fotos'))?.t ?? 0);
export const formatarTamanho = (b: number) =>
  b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2).replace('.', ',')} GB` : `${Math.max(0, Math.round(b / 1024 ** 2))} MB`;

export const fotosAtivas = driveAtivo;

const rFoto = (r: Record<string, any>): Foto => ({
  id: r.id, atendimentoId: r.atendimento_id, chave: r.chave, tipo: r.tipo, tamanho: r.tamanho,
  etapa: r.etapa, autorTipo: r.autor_tipo, autorNome: r.autor_nome, tecnicoId: r.tecnico_id, criadoEm: r.criado_em,
});

export const listarFotos = async (atendimentoId: string): Promise<Foto[]> =>
  (await todos('SELECT * FROM fotos WHERE atendimento_id = ? ORDER BY criado_em', atendimentoId)).map(rFoto);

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
  if (!(await driveAtivo())) throw new ErroValidacao('O envio de fotos ainda não foi configurado (Google Drive).');
  if (arquivos.length > MAX_FOTOS_POR_ENVIO) throw new ErroValidacao(`Envie no máximo ${MAX_FOTOS_POR_ENVIO} fotos por vez.`);
  for (const a of arquivos) {
    if (!TIPOS[a.type]) throw new ErroValidacao(`"${a.name}" não é uma imagem aceita (use JPG, PNG ou WEBP).`);
    if (a.size > MAX_BYTES) throw new ErroValidacao(`A imagem "${a.name}" é grande demais (máx. 8 MB).`);
  }
  const novos = arquivos.reduce((t, a) => t + a.size, 0);
  if ((await espacoUsado()) + novos > LIMITE_BYTES)
    throw new ErroValidacao(`O espaço para fotos chegou ao limite de ${formatarTamanho(LIMITE_BYTES)}. Apague fotos antigas para liberar espaço.`);
  const ch = await buscarAtendimento(atendimentoId);
  const os = ch ? numeroOS(ch.numero) : 'chamado';
  for (const a of arquivos) {
    const id = crypto.randomUUID();
    const nome = `${os}_${etapa}_${new Date().toISOString().slice(0, 10)}_${id.slice(0, 8)}.${TIPOS[a.type]}`;
    const arquivoId = await enviarArquivo(nome, a.type, await a.arrayBuffer());
    await exec(
      'INSERT INTO fotos (id, atendimento_id, chave, tipo, tamanho, etapa, autor_tipo, autor_nome, tecnico_id, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, atendimentoId, arquivoId, a.type, a.size, etapa, autor.tipo, autor.nome, autor.tecnicoId, new Date().toISOString(),
    );
  }
  return arquivos.length;
}

// Tira a foto do cache da Cloudflare (CDN) quando ela é apagada
const limparCache = async (id: string) => {
  try { await (globalThis as { caches?: { default?: Cache } }).caches?.default?.delete(`https://cache-fotos.interno/fotos/${id}`); } catch {}
};

export async function apagarFoto(id: string) {
  const foto = await buscarFoto(id);
  if (!foto) return;
  if (await driveAtivo()) await apagarArquivo(foto.chave);
  await limparCache(id);
  await exec('DELETE FROM fotos WHERE id = ?', id);
}

// Usado ao excluir um chamado
export async function apagarFotosDoChamado(atendimentoId: string) {
  const fotos = await listarFotos(atendimentoId);
  if (fotos.length && (await driveAtivo())) for (const f of fotos) await apagarArquivo(f.chave);
  for (const f of fotos) await limparCache(f.id);
  await exec('DELETE FROM fotos WHERE atendimento_id = ?', atendimentoId);
}

// Abre o arquivo da foto no Google Drive (para a rota /fotos/[id])
export const abrirArquivo = (chave: string) => baixarArquivo(chave);
