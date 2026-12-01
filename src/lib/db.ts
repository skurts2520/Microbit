import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// ---------- Tipos ----------
export interface Cliente {
  id: string;
  nome: string;
  documento: string; // CPF ou CNPJ
  telefone: string;
  email: string;
  endereco: string;
  observacoes: string;
  criadoEm: string;
}

export interface Tecnico {
  id: string;
  nome: string;
  telefone: string;
  email: string;
  especialidade: string;
  ativo: boolean;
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

interface Banco {
  seqAtendimento: number;
  clientes: Cliente[];
  tecnicos: Tecnico[];
  impressoras: Impressora[];
  atendimentos: Atendimento[];
}

// ---------- Armazenamento (arquivo JSON) ----------
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data')); // TODO: trocar por Cloudflare D1
const DB_FILE = path.join(DATA_DIR, 'db.json');

const vazio = (): Banco => ({ seqAtendimento: 0, clientes: [], tecnicos: [], impressoras: [], atendimentos: [] });

function ler(): Banco {
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    return { ...vazio(), ...JSON.parse(raw) };
  } catch {
    return vazio();
  }
}

function salvar(db: Banco) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE); // gravação atômica
  } catch (e) {
    console.error('Falha ao gravar dados:', e);
    // Na Cloudflare não há disco permanente: é preciso ligar o banco D1
    throw new ErroValidacao('Não foi possível salvar: o banco de dados ainda não está configurado neste servidor.');
  }
}

function alterar<T>(fn: (db: Banco) => T): T {
  const db = ler();
  const r = fn(db);
  salvar(db);
  return r;
}

const novoId = () => crypto.randomUUID();
const agora = () => new Date().toISOString();

export class ErroValidacao extends Error {}

const txt = (v: FormDataEntryValue | null, max = 500) => String(v ?? '').trim().slice(0, max);
const obrig = (v: string, campo: string) => {
  if (!v) throw new ErroValidacao(`O campo "${campo}" é obrigatório.`);
  return v;
};
const norm = (s: string) => s.replace(/\s+/g, '').toUpperCase();

// ---------- Leitura ----------
export const listar = () => ler();
export const buscarCliente = (id: string) => ler().clientes.find((c) => c.id === id);
export const buscarTecnico = (id: string) => ler().tecnicos.find((t) => t.id === id);
export const buscarImpressora = (id: string) => ler().impressoras.find((i) => i.id === id);
export const buscarAtendimento = (id: string) => ler().atendimentos.find((a) => a.id === id);

// ---------- Clientes ----------
export function salvarCliente(f: FormData, id?: string) {
  const dados = {
    nome: obrig(txt(f.get('nome'), 160), 'Nome / Razão social'),
    documento: txt(f.get('documento'), 20),
    telefone: obrig(txt(f.get('telefone'), 30), 'Telefone'),
    email: txt(f.get('email'), 160),
    endereco: txt(f.get('endereco'), 300),
    observacoes: txt(f.get('observacoes'), 1000),
  };
  if (dados.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) throw new ErroValidacao('E-mail inválido.');
  return alterar((db) => {
    if (dados.documento) {
      const dup = db.clientes.find((c) => c.id !== id && norm(c.documento) === norm(dados.documento));
      if (dup) throw new ErroValidacao(`Já existe um cliente com o CPF/CNPJ ${dados.documento} (${dup.nome}).`);
    }
    if (id) {
      const c = db.clientes.find((x) => x.id === id);
      if (!c) throw new ErroValidacao('Cliente não encontrado.');
      Object.assign(c, dados);
      return c;
    }
    const c: Cliente = { id: novoId(), criadoEm: agora(), ...dados };
    db.clientes.push(c);
    return c;
  });
}

export function excluirCliente(id: string) {
  alterar((db) => {
    if (db.atendimentos.some((a) => a.clienteId === id))
      throw new ErroValidacao('Este cliente possui atendimentos e não pode ser excluído.');
    if (db.impressoras.some((i) => i.clienteId === id))
      throw new ErroValidacao('Este cliente possui impressoras cadastradas. Exclua ou transfira as impressoras primeiro.');
    db.clientes = db.clientes.filter((c) => c.id !== id);
  });
}

// ---------- Técnicos ----------
export function salvarTecnico(f: FormData, id?: string) {
  const dados = {
    nome: obrig(txt(f.get('nome'), 160), 'Nome'),
    telefone: obrig(txt(f.get('telefone'), 30), 'Telefone'),
    email: txt(f.get('email'), 160),
    especialidade: txt(f.get('especialidade'), 120),
    ativo: f.get('ativo') === 'on',
  };
  if (dados.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) throw new ErroValidacao('E-mail inválido.');
  return alterar((db) => {
    if (id) {
      const t = db.tecnicos.find((x) => x.id === id);
      if (!t) throw new ErroValidacao('Técnico não encontrado.');
      Object.assign(t, dados);
      return t;
    }
    const t: Tecnico = { id: novoId(), criadoEm: agora(), ...dados };
    db.tecnicos.push(t);
    return t;
  });
}

export function excluirTecnico(id: string) {
  alterar((db) => {
    if (db.atendimentos.some((a) => a.tecnicoId === id))
      throw new ErroValidacao('Este técnico possui atendimentos. Desative-o em vez de excluir.');
    db.tecnicos = db.tecnicos.filter((t) => t.id !== id);
  });
}

// ---------- Impressoras ----------
export function salvarImpressora(f: FormData, id?: string) {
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
  return alterar((db) => {
    if (dados.clienteId && !db.clientes.some((c) => c.id === dados.clienteId))
      throw new ErroValidacao('Selecione um cliente válido.');
    const dupSerie = db.impressoras.find((i) => i.id !== id && norm(i.numeroSerie) === norm(dados.numeroSerie));
    if (dupSerie) throw new ErroValidacao(`O número de série ${dados.numeroSerie} já está cadastrado.`);
    if (dados.chavePrintwayy) {
      const dupChave = db.impressoras.find((i) => i.id !== id && i.chavePrintwayy === dados.chavePrintwayy);
      if (dupChave) throw new ErroValidacao(`Esta chave PrintWayy já pertence à impressora ${dupChave.numeroSerie}.`);
    }
    if (id) {
      const i = db.impressoras.find((x) => x.id === id);
      if (!i) throw new ErroValidacao('Impressora não encontrada.');
      Object.assign(i, dados);
      return i;
    }
    const i: Impressora = { id: novoId(), criadoEm: agora(), ...dados };
    db.impressoras.push(i);
    return i;
  });
}

// Vincula (ou transfere) uma impressora a um cliente pelo número de série
export function vincularPorSerie(serie: string, clienteId: string) {
  const sn = norm(obrig(serie.trim(), 'Número de série'));
  obrig(clienteId, 'Cliente');
  return alterar((db) => {
    const cliente = db.clientes.find((c) => c.id === clienteId);
    if (!cliente) throw new ErroValidacao('Selecione um cliente válido.');
    const imp = db.impressoras.find((i) => norm(i.numeroSerie) === sn);
    if (!imp)
      throw new ErroValidacao(`Nenhuma impressora com o número de série ${sn}. Cadastre-a primeiro em "Nova impressora".`);
    const anterior = db.clientes.find((c) => c.id === imp.clienteId);
    if (imp.clienteId && db.atendimentos.some((a) => a.impressoraId === imp.id && a.status === 'aberto' && a.clienteId !== clienteId))
      throw new ErroValidacao(`A impressora ${imp.numeroSerie} tem chamado aberto com ${anterior?.nome}. Feche-o antes de transferir.`);
    imp.clienteId = clienteId;
    return { imp, cliente, anterior };
  });
}

export function desvincularImpressora(id: string) {
  return alterar((db) => {
    const imp = db.impressoras.find((i) => i.id === id);
    if (!imp) throw new ErroValidacao('Impressora não encontrada.');
    if (db.atendimentos.some((a) => a.impressoraId === id && a.status === 'aberto'))
      throw new ErroValidacao('Esta impressora tem chamado aberto.');
    imp.clienteId = '';
    return imp;
  });
}

export function excluirImpressora(id: string) {
  alterar((db) => {
    if (db.atendimentos.some((a) => a.impressoraId === id && a.status === 'aberto'))
      throw new ErroValidacao('Esta impressora tem atendimento em aberto.');
    db.impressoras = db.impressoras.filter((i) => i.id !== id);
  });
}

// ---------- Atendimentos ----------
const PRIORIDADES: Prioridade[] = ['baixa', 'media', 'alta', 'urgente'];

export function criarAtendimento(f: FormData) {
  const prioridade = txt(f.get('prioridade'), 10) as Prioridade;
  const dados = {
    clienteId: obrig(txt(f.get('clienteId'), 60), 'Cliente'),
    impressoraId: txt(f.get('impressoraId'), 60),
    tecnicoId: txt(f.get('tecnicoId'), 60), // pode ser definido depois
    titulo: obrig(txt(f.get('titulo'), 160), 'Assunto'),
    descricao: obrig(txt(f.get('descricao'), 4000), 'Descrição do problema'),
    prioridade: PRIORIDADES.includes(prioridade) ? prioridade : 'media',
  };
  return alterar((db) => {
    if (!db.clientes.some((c) => c.id === dados.clienteId)) throw new ErroValidacao('Selecione um cliente válido.');
    if (dados.tecnicoId && !db.tecnicos.some((t) => t.id === dados.tecnicoId))
      throw new ErroValidacao('Selecione um técnico válido.');
    if (dados.impressoraId) {
      const imp = db.impressoras.find((i) => i.id === dados.impressoraId);
      if (!imp || imp.clienteId !== dados.clienteId)
        throw new ErroValidacao('A impressora selecionada não pertence a este cliente.');
    }
    db.seqAtendimento += 1;
    const a: Atendimento = {
      id: novoId(),
      numero: db.seqAtendimento,
      status: 'aberto',
      solucao: '',
      abertoEm: agora(),
      fechadoEm: '',
      ...dados,
    };
    db.atendimentos.push(a);
    return a;
  });
}

export function atualizarAtendimento(id: string, f: FormData) {
  const prioridade = txt(f.get('prioridade'), 10) as Prioridade;
  const tecnicoId = txt(f.get('tecnicoId'), 60);
  return alterar((db) => {
    const a = db.atendimentos.find((x) => x.id === id);
    if (!a) throw new ErroValidacao('Chamado não encontrado.');
    if (tecnicoId) {
      if (!db.tecnicos.some((t) => t.id === tecnicoId)) throw new ErroValidacao('Técnico inválido.');
      a.tecnicoId = tecnicoId;
    }
    if (PRIORIDADES.includes(prioridade)) a.prioridade = prioridade;
    return a;
  });
}

// Relatório do técnico: o que foi feito para resolver. fechar=true encerra o chamado.
export function registrarSolucao(id: string, f: FormData, fechar: boolean) {
  const solucao = txt(f.get('solucao'), 4000);
  const tecnicoId = txt(f.get('tecnicoId'), 60);
  if (fechar && !solucao) throw new ErroValidacao('Descreva o que foi feito para resolver antes de fechar o chamado.');
  return alterar((db) => {
    const a = db.atendimentos.find((x) => x.id === id);
    if (!a) throw new ErroValidacao('Chamado não encontrado.');
    if (tecnicoId) {
      if (!db.tecnicos.some((t) => t.id === tecnicoId)) throw new ErroValidacao('Técnico inválido.');
      a.tecnicoId = tecnicoId;
    }
    a.solucao = solucao;
    if (fechar) {
      a.status = 'fechado';
      a.fechadoEm = agora();
    }
    return a;
  });
}

export function reabrirAtendimento(id: string) {
  return alterar((db) => {
    const a = db.atendimentos.find((x) => x.id === id);
    if (!a) throw new ErroValidacao('Chamado não encontrado.');
    a.status = 'aberto';
    a.fechadoEm = '';
    return a;
  });
}

export function excluirAtendimento(id: string) {
  alterar((db) => {
    db.atendimentos = db.atendimentos.filter((a) => a.id !== id);
  });
}
