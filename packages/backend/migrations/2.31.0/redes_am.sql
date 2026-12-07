-- GT "Redes.A&M": perspectiva, ferramenta "tópicos de escopo", receita, comunidade e tabela.
-- Idempotente e sem ids fixos. Cada sequence é alinhada antes do insert (há ids inseridos à mão).
-- Pressupõe as ferramentas 4 (membros) e 1 (conversa) e o usuário 1 (administrador).

BEGIN;

SELECT setval('public.perspectives_id_seq',(SELECT COALESCE(MAX(id), 1) FROM public.perspectives));
INSERT INTO public.perspectives ("name", config, network_community_id, adm_community_id, aliases)
SELECT 'Redes.A&M', '{"key": "redes_am"}'::jsonb, NULL, NULL, '{redes_am}'
WHERE NOT EXISTS (SELECT 1 FROM public.perspectives WHERE 'redes_am' = ANY(aliases));

SELECT setval('public.community_types_id_seq',(SELECT COALESCE(MAX(id), 1) FROM public.community_types));
INSERT INTO public.community_types (alias, perspective_id)
SELECT 'redes_am', p.id FROM public.perspectives p
WHERE 'redes_am' = ANY(p.aliases)
  AND NOT EXISTS (SELECT 1 FROM public.community_types WHERE alias = 'redes_am');

SELECT setval('public.dorothy_tools_id_seq',(SELECT COALESCE(MAX(id), 1) FROM public.dorothy_tools));
INSERT INTO public.dorothy_tools ("createdAt", "updatedAt", "type", "element", "class", "parentId", descriptor_json)
SELECT now(), now(), 'native', 'ScopeTopics', 'community', NULL,
       '{"icon": "home", "alias": "topicos", "title": "tópicos de escopo", "description": "Tópicos de escopo"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM public.dorothy_tools WHERE element = 'ScopeTopics');

SELECT setval('public.dorothy_community_recipes_id_seq',(SELECT COALESCE(MAX(id), 1) FROM public.dorothy_community_recipes));
INSERT INTO public.dorothy_community_recipes ("name", obs, descriptor_json, "createdAt", "updatedAt", "type", alias)
SELECT 'redes_am', NULL,
       jsonb_build_object(
         'title', '%TITLE%',
         'tools', jsonb_build_array(
            jsonb_build_object('id', (SELECT id FROM public.dorothy_tools WHERE element = 'ScopeTopics' LIMIT 1)),
            jsonb_build_object('id', 4), jsonb_build_object('id', 1)),
         'includes', '[]'::jsonb,
         'perspective', (SELECT id FROM public.perspectives WHERE 'redes_am' = ANY(aliases) LIMIT 1)),
       now(), now(), 'redes_am', 'redes_am'
WHERE NOT EXISTS (SELECT 1 FROM public.dorothy_community_recipes WHERE alias = 'redes_am');

SELECT setval('public.dorothy_communities_id_seq',(SELECT COALESCE(MAX(id), 1) FROM public.dorothy_communities));
INSERT INTO public.dorothy_communities (members_only, descriptor_url, descriptor_json, "createdAt", "updatedAt", alias, "type")
SELECT false, NULL, jsonb_set(r.descriptor_json, '{title}', '"Redes.A&M"'), now(), now(), 'redes_am', 'redes_am'
FROM public.dorothy_community_recipes r
WHERE r.alias = 'redes_am'
  AND NOT EXISTS (SELECT 1 FROM public.dorothy_communities WHERE trim("type") = 'redes_am');

INSERT INTO public.dorothy_members ("communityId", "userId", "type", "createdAt", "updatedAt", "order")
SELECT c.id, 1, 'adm', now(), now(), 0
FROM public.dorothy_communities c
WHERE trim(c."type") = 'redes_am'
  AND EXISTS (SELECT 1 FROM public.dorothy_users WHERE id = 1)
  AND NOT EXISTS (SELECT 1 FROM public.dorothy_members m WHERE m."communityId" = c.id AND m."userId" = 1);

CREATE TABLE IF NOT EXISTS public.scope_topics (
  id           serial PRIMARY KEY,
  community_id int4 NOT NULL REFERENCES public.dorothy_communities(id) ON DELETE CASCADE,
  title        varchar(255) NOT NULL,
  description  text NOT NULL DEFAULT '',
  author_id    int4 NOT NULL REFERENCES public.dorothy_users(id),
  tags         varchar(100)[] NOT NULL DEFAULT '{}',
  scale        varchar(60) CHECK (scale IN ('entidades/GTs', 'indivíduos', 'transversal', 'Não é uma questão de análise de redes')),
  "createdAt"  timestamp NOT NULL DEFAULT now(),
  "updatedAt"  timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scope_topics_community_idx ON public.scope_topics (community_id);

COMMIT;
