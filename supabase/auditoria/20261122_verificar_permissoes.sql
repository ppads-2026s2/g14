-- CONSULTAS SOMENTE LEITURA; executar apos a migration de endurecimento.
-- 1) Políticas de INSERT e SELECT em tabelas críticas.
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('usuario','inscricao','evento','atividade','evento_organizador','presenca')
order by tablename, policyname;

-- 2) Funções expostas e seus privilégios; observar outras RPCs não auditadas.
select p.proname,
       pg_get_function_identity_arguments(p.oid) as argumentos,
       p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as executavel_anon,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as executavel_autenticado
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by p.proname, argumentos;

-- 3) Perfis e vínculo de Auth (apenas totais; sem emails nem UUIDs).
select perfil,
       count(*) as usuarios,
       count(auth_user_id) as vinculados_supabase_auth
from public.usuario
 group by perfil order by perfil;

-- 4) Permissões efetivas de INSERT nas tabelas administrativas.
select t.relname as tabela, r.rolname as papel,
       has_table_privilege(r.rolname, t.oid, 'INSERT') as grant_insert
from pg_class t
join pg_namespace n on n.oid = t.relnamespace
cross join pg_roles r
where n.nspname = 'public'
  and t.relname in ('evento','atividade','evento_organizador')
  and r.rolname in ('anon','authenticated')
order by tabela, papel;
