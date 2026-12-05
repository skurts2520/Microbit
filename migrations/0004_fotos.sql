-- Fotos dos chamados (prints do WhatsApp, foto do erro, foto do local da impressora…).
-- O arquivo da foto fica no Cloudflare R2 (binding "FOTOS"); aqui fica só o registro.
-- O sistema aplica esta alteração automaticamente (src/lib/db.ts).
CREATE TABLE IF NOT EXISTS fotos (
  id             TEXT PRIMARY KEY,
  atendimento_id TEXT NOT NULL,
  chave          TEXT NOT NULL,
  tipo           TEXT NOT NULL DEFAULT 'image/jpeg',
  tamanho        INTEGER NOT NULL DEFAULT 0,
  etapa          TEXT NOT NULL DEFAULT 'abertura',
  autor_tipo     TEXT NOT NULL DEFAULT 'admin',
  autor_nome     TEXT NOT NULL DEFAULT '',
  tecnico_id     TEXT NOT NULL DEFAULT '',
  criado_em      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fotos_atendimento ON fotos (atendimento_id);
