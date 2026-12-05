// Camada de dados da Microbit — Cloudflare D1 (SQLite).
// O banco é acessado pelo binding "DB" declarado em wrangler.jsonc.
import { env } from 'cloudflare:workers';
import schemaSql from '../../migrations/0001_inicial.sql?raw';
import migracao0002 from '../../migrations/0002_cliente_chave_monitorando.sql?raw';
import migracao0003 from '../../migrations/0003_login_tecnicos.sql?raw';
import { hashSenha, conferirSenha } from './senha';
import { formatarTelefone } from './format';
import migracao0004 from '../../migrations/0004_fotos.sql?raw';
import migracao0005 from '../../migrations/0005_config.sql?raw';

// ---------- Tipos ----------
export interface Cliente {
  id: string;
  nome: string;
  documento: string; // CPF ou CNPJ
  telefone: string;
  email: string;
  endereco: string;
  observacoes: string;
  chave: string; // 20 pares hexadecimais: 48-3D-31-...-0B
  monitorando: boolean;
  criadoEm: string;
}

export interface Tecnico {
  id: string;
  nome: string;
  telefone: string;
  email: string;
  especialidade: string;
  ativo: boolean;
  usuario: string; // login do técnico ('' = sem acesso ao sistema)
  temSenha: boolean;
  criadoEm: string;
}

export interface Impressora {
  id: string;
  clienteId: string;
  marca: string;
  modelo: string;
  numeroSerie: string;
  chavePrintwayy: string;
  localizacao: string;
  criadoEm: string;
}

export type StatusAtendimento = 'aberto' | 'fechado';
export type Prioridade = 'baixa' | 'media' | 'alta' | 'urgente';

export interface Atendimento {
  id: string;
  numero: number;
  clienteId: string;
  impressoraId: string;
  tecnicoId: string;
  titulo: string;
  descricao: string;
  prioridade: Prioridade;
  status: StatusAtendimento;
  solucao: string;
  abertoEm: string;
  fechadoEm: string;
}

export interface Banco {
  clientes: Cliente[];
  tecnicos: Tecnico[];
  impressoras: Impressora[];
  atendimentos: Atendimento[];
}

export class ErroValidacao extends Error {}

// ---------- Conexão e criação automática das tabelas ----------
type Linha = Record<string, any>;
// Guarda só SE o banco já foi preparado (um booleano), nunca a tarefa em andamento:
// a Cloudflare não deixa uma visita esperar uma promessa criada por outra visita.
let preparado = false;

function banco(): D1Database {
  const db = (env as { DB?: D1Database }).DB;
  if (!db) throw new ErroValidacao('Banco de dados D1 não configurado: falta o binding "DB" no Worker.');
  return db;
}

const comandosSql = (sql: string) =>
  sql
    .split(/;\s*$/m)
    .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);

// Cria as tabelas e aplica alterações novas no banco existente, sem perder dados
async function preparar(d: D1Database) {
  await d.batch(comandosSql(schemaSql).map((c) => d.prepare(c)));
  // Atualizações (0002 a 0005): o banco de produção já está com elas aplicadas.
  // Rodam de novo a cada início só por segurança — e uma falha aqui NUNCA pode derrubar o sistema.
  for (const c of [...comandosSql(migracao0002), ...comandosSql(migracao0003), ...comandosSql(migracao0004), ...comandosSql(migracao0005)]) {
    try {
      await d.prepare(c).run();
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (!/duplicate column|already exists/i.test(msg)) console.warn('[banco] atualização ignorada:', msg, '| comando:', c.slice(0, 80));
    }
  }
}

async function db(): Promise<D1Database> {
  const d = banco();
  if (!preparado) {
    try {
      await preparar(d);
      preparado = true;
    } catch (e) {
      console.error('[banco] falha ao preparar:', String((e as Error)?.message ?? e));
      throw e;
    }
  }
  return d;
}

export const todos = async (sql: string, ...p: unknown[]) => ((await (await db()).prepare(sql).bind(...p).all<Linha>()).results ?? []);
export const um = async (sql: string, ...p: unknown[]) => (await (await db()).prepare(sql).bind(...p).first<Linha>()) ?? undefined;
export const exec = async (sql: string, ...p: unknown[]) => (await db()).prepare(sql).bind(...p).run();

// ---------- Conversão linha <-> objeto ----------
const rCliente = (r: Linha): Cliente => ({
  id: r.id, nome: r.nome, documento: r.documento, telefone: r.telefone, email: r.email,
  endereco: r.endereco, observacoes: r.observacoes, chave: r.chave ?? '', monitorando: !!r.monitorando,
  criadoEm: r.criado_em,
});
const rTecnico = (r: Linha): Tecnico => ({
  id: r.id, nome: r.nome, telefone: r.telefone, email: r.email, especialidade: r.especialidade,
  ativo: !!r.ativo, usuario: r.usuario ?? '', temSenha: !!r.senha_hash, criadoEm: r.criado_em,
});
const rImpressora = (r: Linha): Impressora => ({
  id: r.id, clienteId: r.cliente_id, marca: r.marca, modelo: r.modelo, numeroSerie: r.numero_serie,
  chavePrintwayy: r.chave_printwayy, localizacao: r.localizacao, criadoEm: r.criado_em,
});
const rAtendimento = (r: Linha): Atendimento => ({
  id: r.id, numero: r.numero, clienteId: r.cliente_id, impressoraId: r.impressora_id, tecnicoId: r.tecnico_id,
  titulo: r.titulo, descricao: r.descricao, prioridade: r.prioridade, status: r.status, solucao: r.solucao,
  abertoEm: r.aberto_em, fechadoEm: r.fechado_em,
});

// ---------- Utilitários ----------
const novoId = () => crypto.randomUUID();
const agora = () => new Date().toISOString();
const txt = (v: FormDataEntryValue | null, max = 500) => String(v ?? '').trim().slice(0, max);
const obrig = (v: string, campo: string) => {
  if (!v) throw new ErroValidacao(`O campo "${campo}" é obrigatório.`);
  return v;
};
const telefoneOk = (v: string, campo = 'Telefone') => {
  const t = formatarTelefone(obrig(v, campo));
  if (!t) throw new ErroValidacao(`O campo "${campo}" precisa ter DDD + número, ex.: (47) 99999-8888.`);
  return t;
};
const norm = (s: string) => s.replace(/\s+/g, '').toUpperCase();
const emailOk = (e: string) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// Chave do cliente: aceita com hífen, dois-pontos, espaços ou tudo junto e
// padroniza para 20 pares hexadecimais em maiúsculas: 48-3D-31-...-0B
export function formatarChaveCliente(v: string) {
  const hex = v.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (!hex) return '';
  if (hex.length !== 40 || /[^0-9a-fA-F\s:\-]/.test(v))
    throw new ErroValidacao('A chave do cliente deve ter 20 pares hexadecimais, ex.: 48-3D-31-3E-1D-44-94-A2-D1-52-91-12-AC-5A-E1-8B-12-0D-BE-0B');
  return hex.match(/../g)!.join('-');
}

// ---------- Leitura ----------
export async function listar(): Promise<Banco> {
  const d = await db();
  const [c, t, i, a] = await d.batch<Linha>([
    d.prepare('SELECT * FROM clientes'),
    d.prepare('SELECT * FROM tecnicos'),
    d.prepare('SELECT * FROM impressoras'),
    d.prepare('SELECT * FROM atendimentos'),
  ]);
  return {
    clientes: (c!.results ?? []).map(rCliente),
    tecnicos: (t!.results ?? []).map(rTecnico),
    impressoras: (i!.results ?? []).map(rImpressora),
    atendimentos: (a!.results ?? []).map(rAtendimento),
  };
}

export const buscarCliente = async (id: string) => { const r = await um('SELECT * FROM clientes WHERE id = ?', id); return r && rCliente(r); };
export const buscarTecnico = async (id: string) => { const r = await um('SELECT * FROM tecnicos WHERE id = ?', id); return r && rTecnico(r); };
export const buscarImpressora = async (id: string) => { const r = await um('SELECT * FROM impressoras WHERE id = ?', id); return r && rImpressora(r); };
export const buscarAtendimento = async (id: string) => { const r = await um('SELECT * FROM atendimentos WHERE id = ?', id); return r && rAtendimento(r); };

// ---------- Clientes ----------
export async function salvarCliente(f: FormData, id?: string) {
  const dados = {
    nome: obrig(txt(f.get('nome'), 160), 'Nome / Razão social'),
    documento: txt(f.get('documento'), 20),
    telefone: telefoneOk(txt(f.get('telefone'), 30)),
    email: txt(f.get('email'), 160),
    endereco: txt(f.get('endereco'), 300),
    observacoes: txt(f.get('observacoes'), 1000),
    chave: formatarChaveCliente(txt(f.get('chave'), 120)),
    monitorando: f.get('monitorando') === 'sim',
  };
  if (!emailOk(dados.email)) throw new ErroValidacao('E-mail inválido.');
  if (dados.chave) {
    const dupChave = await um('SELECT nome FROM clientes WHERE chave = ? AND id <> ?', dados.chave, id ?? '');
    if (dupChave) throw new ErroValidacao(`Esta chave já pertence ao cliente ${dupChave.nome}.`);
  }
  const docNorm = norm(dados.documento);
  if (docNorm) {
    const dup = await um('SELECT nome FROM clientes WHERE documento_norm = ? AND id <> ?', docNorm, id ?? '');
    if (dup) throw new ErroValidacao(`Já existe um cliente com o CPF/CNPJ ${dados.documento} (${dup.nome}).`);
  }
  if (id) {
    const r = await exec(
      'UPDATE clientes SET nome=?, documento=?, documento_norm=?, telefone=?, email=?, endereco=?, observacoes=?, chave=?, monitorando=? WHERE id=?',
      dados.nome, dados.documento, docNorm, dados.telefone, dados.email, dados.endereco, dados.observacoes,
      dados.chave, dados.monitorando ? 1 : 0, id,
    );
    if (!r.meta.changes) throw new ErroValidacao('Cliente não encontrado.');
    return (await buscarCliente(id))!;
  }
  const c: Cliente = { id: novoId(), criadoEm: agora(), ...dados };
  await exec(
    'INSERT INTO clientes (id, nome, documento, documento_norm, telefone, email, endereco, observacoes, chave, monitorando, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    c.id, c.nome, c.documento, docNorm, c.telefone, c.email, c.endereco, c.observacoes, c.chave, c.monitorando ? 1 : 0, c.criadoEm,
  );
  return c;
}

export async function excluirCliente(id: string) {
  if (await um('SELECT 1 FROM atendimentos WHERE cliente_id = ? LIMIT 1', id))
    throw new ErroValidacao('Este cliente possui chamados e não pode ser excluído.');
  if (await um('SELECT 1 FROM impressoras WHERE cliente_id = ? LIMIT 1', id))
    throw new ErroValidacao('Este cliente possui impressoras vinculadas. Desvincule ou transfira as impressoras primeiro.');
  await exec('DELETE FROM clientes WHERE id = ?', id);
}

// ---------- Técnicos ----------
// Usuário de login: letras minúsculas, números, ponto, hífen e sublinhado
const usuarioOk = (u: string) => /^[a-z0-9._-]{3,40}$/.test(u);

export async function salvarTecnico(f: FormData, id?: string) {
  const dados = {
    nome: obrig(txt(f.get('nome'), 160), 'Nome'),
    telefone: telefoneOk(txt(f.get('telefone'), 30)),
    email: txt(f.get('email'), 160),
    especialidade: txt(f.get('especialidade'), 120),
    ativo: f.get('ativo') === 'on',
    usuario: txt(f.get('usuario'), 40).toLowerCase(),
  };
  const senha = String(f.get('senha') ?? '');
  if (!emailOk(dados.email)) throw new ErroValidacao('E-mail inválido.');
  if (dados.usuario && !usuarioOk(dados.usuario))
    throw new ErroValidacao('Usuário de login inválido: use de 3 a 40 letras minúsculas, números, ponto, hífen ou sublinhado (sem espaços).');
  if (senha && senha.length < 6) throw new ErroValidacao('A senha do técnico precisa ter pelo menos 6 caracteres.');
  if (senha && !dados.usuario) throw new ErroValidacao('Informe o usuário de login junto com a senha.');
  if (dados.usuario) {
    const dup = await um('SELECT nome FROM tecnicos WHERE usuario = ? AND id <> ?', dados.usuario, id ?? '');
    if (dup) throw new ErroValidacao(`O usuário "${dados.usuario}" já é usado pelo técnico ${dup.nome}.`);
  }
  const anterior = id ? await um('SELECT usuario, senha_hash FROM tecnicos WHERE id = ?', id) : undefined;
  if (id && !anterior) throw new ErroValidacao('Técnico não encontrado.');
  // Senha em branco na edição = mantém a atual. Sem usuário = sem acesso.
  const senhaHash = !dados.usuario ? '' : senha ? await hashSenha(senha) : (anterior?.senha_hash ?? '');
  if (dados.usuario && !senhaHash) throw new ErroValidacao('Defina uma senha para o login do técnico.');

  if (id) {
    await exec(
      'UPDATE tecnicos SET nome=?, telefone=?, email=?, especialidade=?, ativo=?, usuario=?, senha_hash=? WHERE id=?',
      dados.nome, dados.telefone, dados.email, dados.especialidade, dados.ativo ? 1 : 0, dados.usuario, senhaHash, id,
    );
    // Desativou, trocou a senha ou o usuário: derruba as sessões abertas do técnico
    if (!dados.ativo || senha || dados.usuario !== anterior!.usuario) await encerrarSessoesTecnico(id);
    return (await buscarTecnico(id))!;
  }
  const t: Tecnico = { id: novoId(), criadoEm: agora(), ...dados, temSenha: !!senhaHash };
  await exec(
    'INSERT INTO tecnicos (id, nome, telefone, email, especialidade, ativo, usuario, senha_hash, criado_em) VALUES (?,?,?,?,?,?,?,?,?)',
    t.id, t.nome, t.telefone, t.email, t.especialidade, t.ativo ? 1 : 0, t.usuario, senhaHash, t.criadoEm,
  );
  return t;
}

export async function excluirTecnico(id: string) {
  if (await um('SELECT 1 FROM atendimentos WHERE tecnico_id = ? LIMIT 1', id))
    throw new ErroValidacao('Este técnico possui chamados. Desative-o em vez de excluir.');
  await encerrarSessoesTecnico(id);
  await exec('DELETE FROM tecnicos WHERE id = ?', id);
}

export const encerrarSessoesTecnico = (id: string) => exec("DELETE FROM sessoes WHERE tipo = 'tecnico' AND tecnico_id = ?", id);

// Chamados de um técnico (área do técnico)
export async function chamadosDoTecnico(
  tecnicoId: string,
): Promise<{ atendimentos: Atendimento[]; clientes: Cliente[]; impressoras: Impressora[] }> {
  const d = await db();
  const [a, c, i] = await d.batch<Linha>([
    d.prepare('SELECT * FROM atendimentos WHERE tecnico_id = ? ORDER BY aberto_em').bind(tecnicoId),
    d.prepare('SELECT c.* FROM clientes c WHERE c.id IN (SELECT cliente_id FROM atendimentos WHERE tecnico_id = ?)').bind(tecnicoId),
    d.prepare('SELECT i.* FROM impressoras i WHERE i.id IN (SELECT impressora_id FROM atendimentos WHERE tecnico_id = ?)').bind(tecnicoId),
  ]);
  return {
    atendimentos: (a!.results ?? []).map(rAtendimento),
    clientes: (c!.results ?? []).map(rCliente),
    impressoras: (i!.results ?? []).map(rImpressora),
  };
}

// ---------- Impressoras ----------
export async function salvarImpressora(f: FormData, id?: string) {
  const dados = {
    clienteId: txt(f.get('clienteId'), 60), // opcional: pode ser vinculada depois pelo nº de série
    marca: obrig(txt(f.get('marca'), 80), 'Marca'),
    modelo: obrig(txt(f.get('modelo'), 120), 'Modelo'),
    numeroSerie: obrig(txt(f.get('numeroSerie'), 80), 'Número de série').toUpperCase(),
    chavePrintwayy: txt(f.get('chavePrintwayy'), 512).replace(/\s+/g, ''),
    localizacao: txt(f.get('localizacao'), 160),
  };
  if (dados.chavePrintwayy && !/^[A-Za-z0-9\-_.:=+/]+$/.test(dados.chavePrintwayy))
    throw new ErroValidacao('A chave PrintWayy contém caracteres inválidos.');
  if (dados.clienteId && !(await um('SELECT 1 FROM clientes WHERE id = ?', dados.clienteId)))
    throw new ErroValidacao('Selecione um cliente válido.');
  const sn = norm(dados.numeroSerie);
  if (await um('SELECT 1 FROM impressoras WHERE serie_norm = ? AND id <> ?', sn, id ?? ''))
    throw new ErroValidacao(`O número de série ${dados.numeroSerie} já está cadastrado.`);
  if (dados.chavePrintwayy) {
    const dup = await um('SELECT numero_serie FROM impressoras WHERE chave_printwayy = ? AND id <> ?', dados.chavePrintwayy, id ?? '');
    if (dup) throw new ErroValidacao(`Esta chave PrintWayy já pertence à impressora ${dup.numero_serie}.`);
  }
  if (id) {
    const r = await exec(
      'UPDATE impressoras SET cliente_id=?, marca=?, modelo=?, numero_serie=?, serie_norm=?, chave_printwayy=?, localizacao=? WHERE id=?',
      dados.clienteId, dados.marca, dados.modelo, dados.numeroSerie, sn, dados.chavePrintwayy, dados.localizacao, id,
    );
    if (!r.meta.changes) throw new ErroValidacao('Impressora não encontrada.');
    return (await buscarImpressora(id))!;
  }
  const i: Impressora = { id: novoId(), criadoEm: agora(), ...dados };
  await exec(
    'INSERT INTO impressoras (id, cliente_id, marca, modelo, numero_serie, serie_norm, chave_printwayy, localizacao, criado_em) VALUES (?,?,?,?,?,?,?,?,?)',
    i.id, i.clienteId, i.marca, i.modelo, i.numeroSerie, sn, i.chavePrintwayy, i.localizacao, i.criadoEm,
  );
  return i;
}

// Vincula (ou transfere) uma impressora a um cliente pelo número de série
export async function vincularPorSerie(serie: string, clienteId: string) {
  const sn = norm(obrig(serie.trim(), 'Número de série'));
  obrig(clienteId, 'Cliente');
  const cRow = await um('SELECT * FROM clientes WHERE id = ?', clienteId);
  if (!cRow) throw new ErroValidacao('Selecione um cliente válido.');
  const iRow = await um('SELECT * FROM impressoras WHERE serie_norm = ?', sn);
  if (!iRow) throw new ErroValidacao(`Nenhuma impressora com o número de série ${sn}. Cadastre-a primeiro em "Nova impressora".`);
  const imp = rImpressora(iRow);
  const cliente = rCliente(cRow);
  const antRow = imp.clienteId ? await um('SELECT * FROM clientes WHERE id = ?', imp.clienteId) : undefined;
  const anterior = antRow ? rCliente(antRow) : undefined;
  if (imp.clienteId && imp.clienteId !== clienteId &&
      (await um("SELECT 1 FROM atendimentos WHERE impressora_id = ? AND status = 'aberto' LIMIT 1", imp.id)))
    throw new ErroValidacao(`A impressora ${imp.numeroSerie} tem chamado aberto com ${anterior?.nome}. Feche-o antes de transferir.`);
  await exec('UPDATE impressoras SET cliente_id = ? WHERE id = ?', clienteId, imp.id);
  imp.clienteId = clienteId;
  return { imp, cliente, anterior };
}

export async function desvincularImpressora(id: string) {
  const imp = await buscarImpressora(id);
  if (!imp) throw new ErroValidacao('Impressora não encontrada.');
  if (await um("SELECT 1 FROM atendimentos WHERE impressora_id = ? AND status = 'aberto' LIMIT 1", id))
    throw new ErroValidacao('Esta impressora tem chamado aberto.');
  await exec("UPDATE impressoras SET cliente_id = '' WHERE id = ?", id);
  return imp;
}

export async function excluirImpressora(id: string) {
  if (await um("SELECT 1 FROM atendimentos WHERE impressora_id = ? AND status = 'aberto' LIMIT 1", id))
    throw new ErroValidacao('Esta impressora tem chamado aberto.');
  await exec('DELETE FROM impressoras WHERE id = ?', id);
}

// ---------- Chamados (atendimentos) ----------
const PRIORIDADES: Prioridade[] = ['baixa', 'media', 'alta', 'urgente'];

export async function criarAtendimento(f: FormData) {
  const prioridade = txt(f.get('prioridade'), 10) as Prioridade;
  const dados = {
    clienteId: obrig(txt(f.get('clienteId'), 60), 'Cliente'),
    impressoraId: txt(f.get('impressoraId'), 60),
    tecnicoId: txt(f.get('tecnicoId'), 60), // pode ser definido depois
    titulo: obrig(txt(f.get('titulo'), 160), 'Assunto'),
    descricao: obrig(txt(f.get('descricao'), 4000), 'Descrição do problema'),
    prioridade: PRIORIDADES.includes(prioridade) ? prioridade : ('media' as Prioridade),
  };
  if (!(await um('SELECT 1 FROM clientes WHERE id = ?', dados.clienteId))) throw new ErroValidacao('Selecione um cliente válido.');
  if (dados.tecnicoId && !(await um('SELECT 1 FROM tecnicos WHERE id = ?', dados.tecnicoId)))
    throw new ErroValidacao('Selecione um técnico válido.');
  if (dados.impressoraId) {
    const imp = await um('SELECT cliente_id FROM impressoras WHERE id = ?', dados.impressoraId);
    if (!imp || imp.cliente_id !== dados.clienteId) throw new ErroValidacao('A impressora selecionada não pertence a este cliente.');
  }
  const id = novoId();
  const abertoEm = agora();
  // Número da OS sequencial, calculado dentro do próprio INSERT (seguro com vários usuários)
  await exec(
    `INSERT INTO atendimentos (id, numero, cliente_id, impressora_id, tecnico_id, titulo, descricao, prioridade, status, solucao, aberto_em, fechado_em)
     VALUES (?, (SELECT COALESCE(MAX(numero), 0) + 1 FROM atendimentos), ?, ?, ?, ?, ?, ?, 'aberto', '', ?, '')`,
    id, dados.clienteId, dados.impressoraId, dados.tecnicoId, dados.titulo, dados.descricao, dados.prioridade, abertoEm,
  );
  return (await buscarAtendimento(id))!;
}

export async function atualizarAtendimento(id: string, f: FormData) {
  const prioridade = txt(f.get('prioridade'), 10) as Prioridade;
  const tecnicoId = txt(f.get('tecnicoId'), 60);
  const a = await buscarAtendimento(id);
  if (!a) throw new ErroValidacao('Chamado não encontrado.');
  if (tecnicoId && !(await um('SELECT 1 FROM tecnicos WHERE id = ?', tecnicoId))) throw new ErroValidacao('Técnico inválido.');
  await exec(
    'UPDATE atendimentos SET tecnico_id = ?, prioridade = ? WHERE id = ?',
    tecnicoId || a.tecnicoId, PRIORIDADES.includes(prioridade) ? prioridade : a.prioridade, id,
  );
}

// Relatório do técnico: o que foi feito para resolver. fechar=true encerra o chamado.
export async function registrarSolucao(id: string, f: FormData, fechar: boolean) {
  const solucao = txt(f.get('solucao'), 4000);
  const tecnicoId = txt(f.get('tecnicoId'), 60);
  if (fechar && !solucao) throw new ErroValidacao('Descreva o que foi feito para resolver antes de fechar o chamado.');
  const a = await buscarAtendimento(id);
  if (!a) throw new ErroValidacao('Chamado não encontrado.');
  if (tecnicoId && !(await um('SELECT 1 FROM tecnicos WHERE id = ?', tecnicoId))) throw new ErroValidacao('Técnico inválido.');
  await exec(
    'UPDATE atendimentos SET tecnico_id = ?, solucao = ?, status = ?, fechado_em = ? WHERE id = ?',
    tecnicoId || a.tecnicoId, solucao, fechar ? 'fechado' : a.status, fechar ? agora() : a.fechadoEm, id,
  );
}

export async function reabrirAtendimento(id: string) {
  const r = await exec("UPDATE atendimentos SET status = 'aberto', fechado_em = '' WHERE id = ?", id);
  if (!r.meta.changes) throw new ErroValidacao('Chamado não encontrado.');
}

export async function excluirAtendimento(id: string) {
  await exec('DELETE FROM atendimentos WHERE id = ?', id);
}

// O técnico só mexe no relatório dos chamados que são dele e que estão abertos
export async function relatorioDoTecnico(id: string, tecnicoId: string, f: FormData, fechar: boolean) {
  const a = await buscarAtendimento(id);
  if (!a || a.tecnicoId !== tecnicoId) throw new ErroValidacao('Chamado não encontrado.');
  if (a.status !== 'aberto') throw new ErroValidacao('Este chamado já foi fechado. Fale com o administrador se precisar reabrir.');
  const solucao = txt(f.get('solucao'), 4000);
  if (fechar && !solucao) throw new ErroValidacao('Escreva o que foi feito antes de finalizar o chamado.');
  await exec(
    "UPDATE atendimentos SET solucao = ?, status = ?, fechado_em = ? WHERE id = ? AND tecnico_id = ? AND status = 'aberto'",
    solucao, fechar ? 'fechado' : 'aberto', fechar ? agora() : '', id, tecnicoId,
  );
}

// O próprio técnico troca a senha (precisa informar a atual)
export async function trocarSenhaTecnico(tecnicoId: string, f: FormData) {
  const atual = String(f.get('atual') ?? '');
  const nova = String(f.get('nova') ?? '');
  const repetir = String(f.get('repetir') ?? '');
  const t = await um('SELECT senha_hash FROM tecnicos WHERE id = ?', tecnicoId);
  if (!t || !(await conferirSenha(atual, t.senha_hash))) throw new ErroValidacao('A senha atual está incorreta.');
  if (nova.length < 6) throw new ErroValidacao('A nova senha precisa ter pelo menos 6 caracteres.');
  if (nova !== repetir) throw new ErroValidacao('A confirmação não confere com a nova senha.');
  await exec('UPDATE tecnicos SET senha_hash = ? WHERE id = ?', await hashSenha(nova), tecnicoId);
}
