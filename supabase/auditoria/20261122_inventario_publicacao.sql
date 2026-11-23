-- Catálogo somente leitura. Sem dados de usuários, inscrições ou presenças.
BEGIN TRANSACTION READ ONLY;

SELECT c.relname AS tabela, c.relrowsecurity AS rls, c.relforcerowsecurity AS rls_forcada,
       r.papel,
       has_table_privilege(r.papel, c.oid, 'SELECT') AS pode_select,
       has_table_privilege(r.papel, c.oid, 'INSERT') AS pode_insert,
       has_table_privilege(r.papel, c.oid, 'UPDATE') AS pode_update,
       has_table_privilege(r.papel, c.oid, 'DELETE') AS pode_delete
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(papel)
WHERE n.nspname = 'public' AND c.relname IN
  ('usuario','inscricao','presenca','local','bloqueio_local','evento','atividade','evento_organizador')
ORDER BY 1, 4;

SELECT tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename IN
  ('usuario','inscricao','presenca','local','bloqueio_local','evento','atividade','evento_organizador')
ORDER BY 1, 2;

SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name IN ('usuario','inscricao','presenca')
ORDER BY table_name, ordinal_position;

WITH contratos(nome) AS (VALUES
  ('registrar_presenca_inscrito'), ('registrar_presenca_avulso'), ('validar_presenca_remota'),
  ('validar_todas_presencas_remotas'), ('remover_presenca_remota'),
  ('inscrever'), ('cancelar_inscricao'), ('promover_inscricao'),
  ('marcar_reconfirmacao'), ('reconfirmar_inscricao')
)
SELECT c.nome, p.oid IS NOT NULL AS existe, pg_get_function_arguments(p.oid) AS argumentos,
       pg_get_function_result(p.oid) AS retorno, p.prosecdef AS security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS executavel_anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS executavel_autenticado
FROM contratos c LEFT JOIN (
  SELECT f.* FROM pg_proc f JOIN pg_namespace n ON n.oid = f.pronamespace
  WHERE n.nspname = 'public'
) p ON p.proname = c.nome
ORDER BY 1, 3;

ROLLBACK;
