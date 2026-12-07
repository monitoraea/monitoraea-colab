-- Revisão dos textos dos cursos abertos conforme o documento "Cursos e Formações" (dez/2026).
-- A frase de chamada de cada curso entra no início da introdução. Idempotente. Rodar depois de formacoes-exemplos.sql.

BEGIN;

UPDATE public.formacoes SET intro = 'Aprenda a registrar e sistematizar experiências socioambientais. O curso apresenta conceitos, abordagens e ferramentas para registrar e sistematizar de forma reflexiva as experiências em projetos, programas, organizações e iniciativas socioambientais.', "updatedAt" = now()
WHERE titulo = 'Curso de Registro e Sistematização de Experiências';

UPDATE public.formacoes_detalhes d SET texto = 'Aberto ao público, especialmente jovens, estudantes de graduação e pós-graduação, técnicos e educadores ambientais.', "updatedAt" = now()
FROM public.formacoes f
WHERE d.formacoes_id = f.id AND d.tipo = 'publico' AND f.titulo = 'Curso de Registro e Sistematização de Experiências';

UPDATE public.formacoes_detalhes d SET texto = 'Fluxo contínuo', "updatedAt" = now()
FROM public.formacoes f
WHERE d.formacoes_id = f.id AND d.tipo = 'prazo' AND f.titulo = 'Curso de Registro e Sistematização de Experiências';

UPDATE public.formacoes SET intro = 'Fortaleça suas práticas de monitoramento e avaliação. Conheça os fundamentos e as metodologias de monitoramento e avaliação de políticas públicas de educação ambiental, com foco nas dimensões e nos indicadores do Sistema MonitoraEA.', "updatedAt" = now()
WHERE titulo = 'Curso de Monitoramento e Avaliação de PPEA';

UPDATE public.formacoes_detalhes d SET texto = 'Aberto ao público, especialmente gestores, técnicos e educadores ambientais', "updatedAt" = now()
FROM public.formacoes f
WHERE d.formacoes_id = f.id AND d.tipo = 'publico' AND f.titulo = 'Curso de Monitoramento e Avaliação de PPEA';

UPDATE public.formacoes_detalhes d SET texto = 'Fluxo contínuo', "updatedAt" = now()
FROM public.formacoes f
WHERE d.formacoes_id = f.id AND d.tipo = 'prazo' AND f.titulo = 'Curso de Monitoramento e Avaliação de PPEA';

COMMIT;
