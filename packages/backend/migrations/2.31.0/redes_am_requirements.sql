-- Tópicos de escopo: itens do levantamento de requisitos. Rodar depois de redes_am_merge_segment.sql. Idempotente.
ALTER TABLE public.scope_topics
  ADD COLUMN IF NOT EXISTS requirements  text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS risks         text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS actors        varchar(100)[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS data_needs    text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS integration   text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS security_lgpd text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS performance   text NOT NULL DEFAULT '';
