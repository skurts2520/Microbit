-- Login dos técnicos e sessões (admin e técnico).
-- O sistema aplica estas alterações automaticamente no banco existente (src/lib/db.ts), sem apagar dados.
ALTER TABLE tecnicos ADD COLUMN usuario TEXT NOT NULL DEFAULT '';
ALTER TABLE tecnicos ADD COLUMN senha_hash TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_tecnicos_usuario ON tecnicos (usuario) WHERE usuario <> '';

-- Sessões de login (tipo = 'admin' ou 'tecnico'). Guarda só o hash do token do cookie.
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash TEXT PRIMARY KEY,
  tipo       TEXT NOT NULL,
  tecnico_id TEXT NOT NULL DEFAULT '',
  criado_em  TEXT NOT NULL,
  expira_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessoes_tecnico ON sessoes (tecnico_id);

-- Tentativas de login erradas por IP + usuário (bloqueio temporário contra chute de senha)
CREATE TABLE IF NOT EXISTS tentativas_login (
  chave      TEXT PRIMARY KEY,
  falhas     INTEGER NOT NULL DEFAULT 0,
  ultima_em  TEXT NOT NULL
);
