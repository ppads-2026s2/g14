-- Inventário e exportação de DEFINIÇÕES, sem chamar nenhuma RPC de presença.
BEGIN TRANSACTION READ ONLY;
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS assinatura,
       pg_get_function_arguments(p.oid) AS argumentos, pg_get_function_result(p.oid) AS retorno,
       p.prosecdef AS security_definer, p.proconfig, pg_get_userbyid(p.proowner) AS proprietario,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
       pg_get_functiondef(p.oid) AS definicao,
       p.proacl AS acl_explicita
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.proname IN (
 'registrar_presenca_inscrito', 'registrar_presenca_avulso', 'validar_presenca_remota',
 'validar_todas_presencas_remotas', 'remover_presenca_remota'
) ORDER BY 1, 2;
ROLLBACK;
