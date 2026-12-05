-- Configurações do sistema (ex.: conexão com o Google Drive para as fotos).
-- O sistema aplica esta alteração automaticamente (src/lib/db.ts).
CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL DEFAULT ''
);
