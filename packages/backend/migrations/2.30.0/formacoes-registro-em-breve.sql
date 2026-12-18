-- Curso de Registro e Sistematização ainda não divulgado: sem link, o portal mostra "Inscrições em breve".
-- Para abrir as inscrições, voltar o link: http://even3.com.br/registro-e-sistematizacao-de-experiencias-810505
-- Idempotente. Rodar depois de formacoes-exemplos.sql (que recoloca o link se executado de novo).

UPDATE public.formacoes SET link = NULL, "updatedAt" = now()
WHERE titulo = 'Curso de Registro e Sistematização de Experiências';
