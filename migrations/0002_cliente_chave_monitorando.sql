-- Chave do cliente (20 pares hexadecimais, ex.: 48-3D-31-3E-1D-44-94-A2-D1-52-91-12-AC-5A-E1-8B-12-0D-BE-0B)
-- e indicação se o cliente está sendo monitorado.
-- O sistema aplica estas alterações automaticamente (src/lib/db.ts).
ALTER TABLE clientes ADD COLUMN chave TEXT NOT NULL DEFAULT '';
ALTER TABLE clientes ADD COLUMN monitorando INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS idx_clientes_chave ON clientes (chave) WHERE chave <> '';
