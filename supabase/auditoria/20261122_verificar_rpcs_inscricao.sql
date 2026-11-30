-- Somente leitura: executar depois da migration no SQL Editor.
select p.proname as funcao, pg_get_function_identity_arguments(p.oid) as parametros,
       p.prosecdef as security_definer,
       has_function_privilege('anon',p.oid,'EXECUTE') as executavel_anon,
       has_function_privilege('authenticated',p.oid,'EXECUTE') as executavel_autenticado
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('inscrever', 'cancelar_inscricao', 'promover_inscricao',
                   'marcar_reconfirmacao', 'reconfirmar_inscricao',
                   '_autorizar_inscricao','_ppads_usuario_logado',
                   '_ppads_autorizar_operacao_inscricao','_ppads_pode_operar_atividade')
order by p.proname;

-- Privilégios de INSERT que devem estar desligados para anon:
select t.tablename,
       has_table_privilege('anon', format('public.%I', t.tablename), 'INSERT') as anon_pode_inserir,
       has_table_privilege('authenticated', format('public.%I', t.tablename), 'INSERT') as auth_tem_grant_insert
from (values ('evento'), ('atividade'), ('evento_organizador'),
             ('local'), ('bloqueio_local')) t(tablename);

-- Ainda pendentes de hardening (auditoria não concluída):
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('usuario','inscricao','evento','atividade','evento_organizador','presenca')
order by tablename, policyname;
