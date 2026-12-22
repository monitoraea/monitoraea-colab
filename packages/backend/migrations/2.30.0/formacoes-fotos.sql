-- Fotos dos cursos abertos em JPEG (curso_1 = Registro, curso_2 = Monitoramento de PPEA).
-- Os arquivos precisam estar no S3 antes de rodar. Idempotente. Rodar depois de formacoes-exemplos.sql.

UPDATE public.formacoes SET thumb = replace(thumb, '.png', '.jpeg'), "updatedAt" = now()
WHERE thumb LIKE '%/formacoes/curso\__.png';
