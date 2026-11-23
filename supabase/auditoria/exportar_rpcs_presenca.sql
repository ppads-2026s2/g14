-- Inventário e exportação de DEFINIÇÕES, sem chamar nenhuma RPC de presença.
BEGIN TRANSACTION READ ONLY;
SELECT n.nspname AS schema, p.proname, pg_get_function_identity_arguments(p.oid) AS assinatura,
       pg_get_function_arguments(p.oid) AS argumentos, pg_get_function_result(p.oid) AS retorno,
       p.prosecdef AS security_definer, p.proconfig, pg_get_userbyid(p.proowner) AS proprietario,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
       pg_get_functiondef(p.oid) AS definicao,
       p.proacl AS acl_explicita
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'ppads_presenca_interna') AND p.prokind = 'f' AND p.proname IN (
 'registrar_presenca_inscrito', 'registrar_presenca_avulso', 'validar_presenca_remota',
 'validar_todas_presencas_remotas', 'remover_presenca_remota',
 '_ppads_usuario_atual', '_ppads_pode_validar_presenca', 'pode_acessar_presenca'
) ORDER BY 1, 2, 3;

-- Contrato dos identificadores e vínculo por evento, somente metadados.
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND (table_name, column_name) IN (
  ('inscricao','codigo_checkin'), ('usuario','cracha'), ('usuario','identificacao_institucional'),
  ('usuario','auth_user_id'), ('atividade','evento_id'),
  ('evento_organizador','evento_id'), ('evento_organizador','usuario_id')
) ORDER BY table_name, column_name;

-- Confere se o esquema permite avulsos, sem selecionar registros de presença.
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'presenca'
ORDER BY ordinal_position;

SELECT conname, pg_get_constraintdef(oid) AS definicao
FROM pg_constraint WHERE conrelid = to_regclass('public.presenca')
ORDER BY conname;

SELECT c.relrowsecurity AS rls, c.relforcerowsecurity AS rls_forcada, r.papel,
       has_table_privilege(r.papel, c.oid, 'SELECT') AS select_tabela,
       has_any_column_privilege(r.papel, c.oid, 'SELECT') AS select_alguma_coluna
FROM pg_class c CROSS JOIN (VALUES ('anon'), ('authenticated')) r(papel)
WHERE c.oid = to_regclass('public.presenca')
ORDER BY r.papel;

SELECT policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'public' AND tablename = 'presenca'
ORDER BY policyname;

-- Dependências registradas que podem manter referência direta à implementação anterior.
SELECT p.oid::regprocedure AS rpc, pg_describe_object(d.classid, d.objid, d.objsubid) AS dependencia
FROM pg_depend d JOIN pg_proc p ON p.oid = d.refobjid
WHERE d.refclassid = 'pg_catalog.pg_proc'::regclass AND d.deptype = 'n'
  AND p.pronamespace = 'public'::regnamespace AND p.proname IN (
    'registrar_presenca_inscrito', 'validar_presenca_remota',
    'validar_todas_presencas_remotas', 'remover_presenca_remota'
  ) ORDER BY 1, 2;

ROLLBACK;
