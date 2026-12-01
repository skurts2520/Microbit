-- Estrutura do banco Microbit (Cloudflare D1 / SQLite).
-- O sistema cria estas tabelas automaticamente no primeiro acesso (src/lib/db.ts).
-- Este arquivo serve como referência e para uso com: npx wrangler d1 migrations apply DB --remote

CREATE TABLE IF NOT EXISTS clientes (
  id             TEXT PRIMARY KEY,
  nome           TEXT NOT NULL,
  documento      TEXT NOT NULL DEFAULT '',
  documento_norm TEXT NOT NULL DEFAULT '',
  telefone       TEXT NOT NULL DEFAULT '',
  email          TEXT NOT NULL DEFAULT '',
  endereco       TEXT NOT NULL DEFAULT '',
  observacoes    TEXT NOT NULL DEFAULT '',
  criado_em      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tecnicos (
  id            TEXT PRIMARY KEY,
  nome          TEXT NOT NULL,
  telefone      TEXT NOT NULL DEFAULT '',
  email         TEXT NOT NULL DEFAULT '',
  especialidade TEXT NOT NULL DEFAULT '',
  ativo         INTEGER NOT NULL DEFAULT 1,
  criado_em     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS impressoras (
  id              TEXT PRIMARY KEY,
  cliente_id      TEXT NOT NULL DEFAULT '',
  marca           TEXT NOT NULL,
  modelo          TEXT NOT NULL,
  numero_serie    TEXT NOT NULL,
  serie_norm      TEXT NOT NULL UNIQUE,
  chave_printwayy TEXT NOT NULL DEFAULT '',
  localizacao     TEXT NOT NULL DEFAULT '',
  criado_em       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_impressoras_cliente ON impressoras (cliente_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_impressoras_chave ON impressoras (chave_printwayy) WHERE chave_printwayy <> '';

CREATE TABLE IF NOT EXISTS atendimentos (
  id            TEXT PRIMARY KEY,
  numero        INTEGER NOT NULL UNIQUE,
  cliente_id    TEXT NOT NULL,
  impressora_id TEXT NOT NULL DEFAULT '',
  tecnico_id    TEXT NOT NULL DEFAULT '',
  titulo        TEXT NOT NULL,
  descricao     TEXT NOT NULL DEFAULT '',
  prioridade    TEXT NOT NULL DEFAULT 'media',
  status        TEXT NOT NULL DEFAULT 'aberto',
  solucao       TEXT NOT NULL DEFAULT '',
  aberto_em     TEXT NOT NULL,
  fechado_em    TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_atendimentos_status ON atendimentos (status);
CREATE INDEX IF NOT EXISTS idx_atendimentos_cliente ON atendimentos (cliente_id);
CREATE INDEX IF NOT EXISTS idx_atendimentos_tecnico ON atendimentos (tecnico_id);
CREATE INDEX IF NOT EXISTS idx_atendimentos_impressora ON atendimentos (impressora_id);
