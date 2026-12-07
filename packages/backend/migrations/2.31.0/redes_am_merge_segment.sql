-- Tópicos de escopo: mesclar e segmentar. Rodar depois de redes_am.sql. Idempotente.
BEGIN;

ALTER TABLE public.scope_topics ADD COLUMN IF NOT EXISTS "closedAt" timestamp NULL;

-- de quais tópicos cada tópico nasceu
CREATE TABLE IF NOT EXISTS public.scope_topic_origins (
  topic_id  int4 NOT NULL REFERENCES public.scope_topics(id) ON DELETE CASCADE,
  source_id int4 NOT NULL REFERENCES public.scope_topics(id) ON DELETE CASCADE,
  kind      varchar(10) NOT NULL CHECK (kind IN ('merge', 'segment')),
  PRIMARY KEY (topic_id, source_id)
);
CREATE INDEX IF NOT EXISTS scope_topic_origins_source_idx ON public.scope_topic_origins (source_id);

COMMIT;
