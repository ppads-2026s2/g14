-- Executar antes e depois. Lê apenas catálogo e gera a reversão exata das ACLs.
BEGIN TRANSACTION READ ONLY;
SELECT t::text AS tabela, r.papel, c.relrowsecurity AS rls,
       has_table_privilege(r.papel, t, 'SELECT') AS select_tabela,
       has_any_column_privilege(r.papel, t, 'SELECT') AS select_alguma_coluna
FROM unnest(ARRAY['public.usuario'::regclass, 'public.inscricao'::regclass]) AS alvo(t)
JOIN pg_class c ON c.oid = t
CROSS JOIN (VALUES ('anon'), ('authenticated')) r(papel)
ORDER BY 1, 2;

SELECT tablename, policyname, roles, permissive, qual
FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('usuario', 'inscricao')
AND cmd IN ('SELECT', 'ALL') ORDER BY 1, 2;

-- Antes da migration, salvar esta saída. Reexecutar sob papel autorizado a assumir
-- os grantors originais. Os comandos restauram ACLs e reabrem a visibilidade anterior.
WITH alvos AS (
  SELECT oid, relname, relacl FROM pg_class
  WHERE oid IN ('public.usuario'::regclass, 'public.inscricao'::regclass)
), grants AS (
  SELECT t.relname, NULL::name AS coluna, x.* FROM alvos t
  CROSS JOIN LATERAL aclexplode(t.relacl) x
  UNION ALL
  SELECT t.relname, a.attname, x.* FROM alvos t
  JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
  CROSS JOIN LATERAL aclexplode(a.attacl) x
)
SELECT format('SET LOCAL ROLE %I; GRANT SELECT%s ON TABLE public.%I TO %s%s; RESET ROLE;',
       pg_get_userbyid(grantor), CASE WHEN coluna IS NULL THEN '' ELSE format(' (%I)', coluna) END,
       relname, CASE WHEN grantee = 0 THEN 'PUBLIC' ELSE 'anon' END,
       CASE WHEN is_grantable THEN ' WITH GRANT OPTION' ELSE '' END) AS sql_reversao
FROM grants WHERE privilege_type = 'SELECT' AND grantee IN (0, 'anon'::regrole::oid)
ORDER BY relname, coluna NULLS FIRST, grantor, grantee;
ROLLBACK;
