-- PPADS / G14 — RPCs de inscrição: identidade validada pelo servidor.
-- Baseline auditada: inscrever com três argumentos e demais RPCs com p_ator.
-- Origem: definições atuais consultadas via pg_get_functiondef no Supabase.
-- NÃO execute diretamente em produção sem backup e validação em projeto de teste.
-- Mantém as assinaturas e as regras de negócio; exige Supabase Auth para operar.
-- Protege RPCs e INSERT administrativo, além de UPDATE e DELETE em locais e bloqueios.
-- NÃO resolve leitura pública de usuario/inscricao, sincronização client-side
-- genérica, demais privilégios/tabelas nem a auditoria completa de presença.
-- O parâmetro p_agora é ignorado para validação de prazo (usa NOW() do servidor).

begin;

-- Segurança contra aplicar a versão errada das funções (e criar overload inseguro).
do $guard$
begin
  if to_regclass('public.usuario') is null
     or to_regclass('public.inscricao') is null
     or to_regclass('public.atividade') is null
     or to_regclass('public.evento_organizador') is null
     or to_regclass('public.local') is null
     or to_regclass('public.bloqueio_local') is null then
    raise exception 'PPADS: tabelas necessárias ausentes.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='usuario' and column_name='auth_user_id'
  ) then
    raise exception 'PPADS: usuario.auth_user_id ausente.';
  end if;
  if to_regprocedure('public.inscrever(uuid,uuid,timestamptz)') is null
     or to_regprocedure('public.cancelar_inscricao(uuid,text,uuid)') is null
     or to_regprocedure('public.promover_inscricao(uuid,uuid)') is null
     or to_regprocedure('public.marcar_reconfirmacao(uuid[],uuid)') is null
     or to_regprocedure('public.reconfirmar_inscricao(uuid,uuid)') is null
     or to_regprocedure('public._perfil(uuid)') is null
     or to_regprocedure('public._autorizar_inscricao(text,uuid,uuid)') is null then
    raise exception 'PPADS: as assinaturas atuais não correspondem às auditadas. NÃO aplicar.';
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in (
        'inscrever', 'cancelar_inscricao', 'promover_inscricao',
        'marcar_reconfirmacao', 'reconfirmar_inscricao'
      )) <> 5 then
    raise exception 'PPADS: há overloads de RPCs de inscrição não auditados.';
  end if;
  if exists (select 1 from public.usuario
      where auth_user_id is not null
      group by auth_user_id having count(*) > 1) then
    raise exception 'PPADS: múltiplos perfis ligados ao mesmo auth_user_id.';
  end if;
end
$guard$;

-- Identidade real, não o UUID informado no navegador.
create or replace function public._ppads_usuario_logado()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select (
    select u.id from public.usuario u
    where u.auth_user_id = (select auth.uid())
  );
$$;

-- Professor: todas as atividades. Organizador: somente eventos associados.
create or replace function public._ppads_pode_operar_atividade(p_atividade uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.atividade a
    join public.usuario u on u.auth_user_id = (select auth.uid())
    where a.id = p_atividade
      and (u.perfil = 'professor'
        or (u.perfil = 'organizador' and exists (
          select 1 from public.evento_organizador eo
          where eo.evento_id = a.evento_id and eo.usuario_id = u.id
        )))
  );
$$;

-- Retorna NULL quando autorizado; JSON com erro quando negado.
-- p_ator opcional é compatibilidade: se informado, DEVE ser o usuário da sessão.
create or replace function public._ppads_autorizar_operacao_inscricao(
  p_acao text, p_ator uuid, p_dono uuid, p_atividade uuid
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_usuario uuid := public._ppads_usuario_logado();
  v_perfil text;
begin
  if v_usuario is null then
    return jsonb_build_object('ok', false, 'rn', 'PERM', 'msg', 'É necessário entrar com sua conta.');
  end if;
  if p_ator is not null and p_ator is distinct from v_usuario then
    return jsonb_build_object('ok', false, 'rn', 'PERM', 'msg', 'Identidade do operador não corresponde à sessão.');
  end if;
  select u.perfil into v_perfil from public.usuario u where u.id = v_usuario;
  if v_perfil = 'professor' then return null; end if;
  if v_perfil = 'organizador' and public._ppads_pode_operar_atividade(p_atividade) then
    return null;
  end if;
  if v_perfil = 'aluno' and p_dono is not distinct from v_usuario
     and p_acao in ('inscrever', 'cancelar', 'reconfirmar') then
    return null;
  end if;
  return jsonb_build_object('ok', false, 'rn', 'PERM',
    'msg', 'Você não tem permissão para operar esta inscrição.');
end;
$$;

-- Compatibilidade defensiva: função legada não conhece o evento.
-- Por segurança, permite SOMENTE ações do próprio participante; não usar
-- para implementar novas ações administrativas.
create or replace function public._autorizar_inscricao(
  p_acao text, p_ator uuid, p_dono uuid
) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  v_usuario uuid := public._ppads_usuario_logado();
begin
  if v_usuario is not null
     and (p_ator is null or p_ator = v_usuario)
     and p_dono = v_usuario
     and p_acao in ('inscrever', 'cancelar', 'reconfirmar') then
    return null;
  end if;
  return jsonb_build_object('ok', false, 'rn', 'PERM',
    'msg', 'Operação não permitida para a sessão autenticada.');
end;
$$;

-- As cinco definições abaixo preservam os locks, filas e regras da versão atual
-- e trocam as checagens vulneráveis pelo usuário obtido do Supabase Auth.

-- Audita as políticas de escrita antes de alterar RLS e permissões.
lock table public.evento, public.atividade, public.evento_organizador,
  public.local, public.bloqueio_local in access exclusive mode;

do $policyguard$
declare
  politica record;
  tabela text;
  eh_local boolean;
  professor text := 'exists (select 1 from public.usuario u
    where u.auth_user_id = (select auth.uid()) and u.perfil = ''professor'')';
begin
  for politica in
    select * from pg_policies
    where schemaname = 'public'
      and tablename in ('evento', 'atividade', 'evento_organizador', 'local', 'bloqueio_local')
      and (cmd in ('INSERT', 'ALL') or
        (tablename in ('local', 'bloqueio_local') and cmd in ('UPDATE', 'DELETE')))
  loop
    eh_local := politica.tablename in ('local', 'bloqueio_local');
    if not eh_local and politica.cmd = 'INSERT'
       and politica.roles = array['authenticated']::name[] and politica.with_check is not null
       and politica.policyname in ('ppads_' || politica.tablename || '_insercao',
                                  'ppads_' || politica.tablename || '_insert_professor',
                                  'ppads_' || politica.tablename || '_insert_guard') then
      continue;
    end if;

    if politica.permissive = 'PERMISSIVE' and politica.roles = array['public']::name[]
       and (
         (politica.cmd = 'INSERT' and politica.qual is null and politica.with_check = 'true'
           and (politica.policyname = case when politica.tablename in ('evento','evento_organizador')
                  then 'Permitir insert em evento' else 'Permitir insert em atividade' end
                or (eh_local and politica.policyname = politica.tablename || '_insercao')))
         or (eh_local and politica.cmd = 'UPDATE' and politica.qual = 'true'
           and coalesce(politica.with_check, 'true') = 'true'
           and politica.policyname = politica.tablename || '_atualizacao')
         or (eh_local and politica.cmd = 'DELETE' and politica.qual = 'true'
           and politica.with_check is null and politica.policyname = politica.tablename || '_exclusao')
       ) then
      execute format('drop policy %I on public.%I', politica.policyname, politica.tablename);
      continue;
    end if;

    if eh_local and politica.roles = array['authenticated']::name[]
       and politica.policyname = 'ppads_' || politica.tablename || '_' || lower(politica.cmd) || '_professor'
       and politica.cmd in ('INSERT', 'UPDATE', 'DELETE') then
      execute format('drop policy %I on public.%I', politica.policyname, politica.tablename);
      continue;
    end if;

    raise exception 'PPADS: política de escrita não auditada: %.% (%).',
      politica.tablename, politica.policyname, politica.cmd;
  end loop;

  foreach tabela in array array['evento', 'atividade', 'evento_organizador'] loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('drop policy if exists %I on public.%I', 'ppads_' || tabela || '_insert_guard', tabela);
    if not exists (select 1 from pg_policies where schemaname = 'public'
        and tablename = tabela and cmd = 'INSERT' and permissive = 'PERMISSIVE') then
      execute format('create policy %I on public.%I for insert to authenticated with check (%s)',
        'ppads_' || tabela || '_insert_professor', tabela, professor);
    end if;
    -- Combina o requisito de professor com os predicados preservados.
    execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (%s)',
      'ppads_' || tabela || '_insert_guard', tabela, professor);
  end loop;

  foreach tabela in array array['local', 'bloqueio_local'] loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)',
      'ppads_' || tabela || '_insert_professor', tabela, professor);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
      'ppads_' || tabela || '_update_professor', tabela, professor, professor);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)',
      'ppads_' || tabela || '_delete_professor', tabela, professor);
  end loop;
end
$policyguard$;

revoke insert on public.evento, public.atividade, public.evento_organizador from public, anon;
grant insert on public.evento, public.atividade, public.evento_organizador to authenticated;
revoke insert, update, delete on public.local, public.bloqueio_local from public, anon;
grant insert, update, delete on public.local, public.bloqueio_local to authenticated;

CREATE OR REPLACE FUNCTION public.inscrever(p_atividade uuid, p_usuario uuid, p_agora timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  a public.atividade%rowtype;
  nova public.inscricao%rowtype;
  v_pos integer;
  v_recusa jsonb;
  c public.atividade%rowtype;
begin
  -- p_agora permanece na assinatura por compatibilidade, mas o prazo usa now() do servidor.
  v_recusa := public._ppads_autorizar_operacao_inscricao('inscrever', null, p_usuario, p_atividade);
  if v_recusa is not null then return v_recusa; end if;

  -- trava a atividade (vagas) e depois o aluno (conflito de horário) — sempre nesta ordem
  select * into a from public.atividade where id = p_atividade for update;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Atividade não encontrada.');
  end if;
  perform 1 from public.usuario where id = p_usuario for update;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Usuário não encontrado.');
  end if;

  if a.status in ('encerrada', 'realizada', 'cancelada', 'rascunho') or a.data_fim < now() then
    return jsonb_build_object('ok', false, 'rn', 'F06', 'msg',
      'Esta atividade está ' ||
      case when a.status in ('realizada', 'cancelada', 'rascunho') then a.status else 'encerrada' end ||
      ' e não aceita novas inscrições.');
  end if;

  if exists (select 1 from public.inscricao
             where atividade_id = p_atividade and usuario_id = p_usuario
               and status in ('confirmada', 'espera', 'concluida')) then
    return jsonb_build_object('ok', false, 'rn', 'RN06',
      'msg', 'Você já possui uma inscrição ativa nesta atividade.');
  end if;

  -- conflito de horário com outra inscrição ativa do mesmo aluno
  select o.* into c
  from public.inscricao i join public.atividade o on o.id = i.atividade_id
  where i.usuario_id = p_usuario and i.atividade_id <> p_atividade
    and i.status in ('confirmada', 'espera')
    and o.status is distinct from 'cancelada'
    and o.data_inicio < a.data_fim and o.data_fim > a.data_inicio
  order by o.data_inicio limit 1;
  if found then
    return jsonb_build_object('ok', false, 'rn', 'HORARIO', 'conflito_id', c.id,
      'msg', 'Conflito de horário: você já está inscrito(a) em "' || c.titulo || '" (' ||
             to_char(c.data_inicio at time zone 'America/Sao_Paulo', 'DD/MM, HH24:MI') || '–' ||
             to_char(c.data_fim at time zone 'America/Sao_Paulo', 'HH24:MI') || ').');
  end if;

  -- RN11 (sem limite) / RN03 (respeita as vagas)
  if a.vagas is null or public._ocupadas(p_atividade) < a.vagas then
    insert into public.inscricao (atividade_id, usuario_id, status, codigo_checkin)
    values (p_atividade, p_usuario, 'confirmada', public._codigo_checkin())
    returning * into nova;
    return jsonb_build_object('ok', true, 'tipo', 'confirmada', 'inscricao_id', nova.id,
                              'msg', 'Inscrição confirmada!');
  end if;

  -- RN04: sem vagas -> fila, se habilitada
  if not coalesce(a.fila_habilitada, false) then
    return jsonb_build_object('ok', false, 'rn', 'RN03',
      'msg', 'Atividade lotada e sem fila de espera habilitada.');
  end if;

  select coalesce(max(posicao), 0) + 1 into v_pos
  from public.inscricao where atividade_id = p_atividade and status = 'espera';

  insert into public.inscricao (atividade_id, usuario_id, status, posicao, codigo_checkin)
  values (p_atividade, p_usuario, 'espera', v_pos, public._codigo_checkin())
  returning * into nova;
  return jsonb_build_object('ok', true, 'tipo', 'espera', 'inscricao_id', nova.id, 'posicao', v_pos,
    'msg', 'Atividade lotada — você entrou na fila de espera na posição ' || v_pos || '.');
exception when unique_violation then
  return jsonb_build_object('ok', false, 'rn', 'RN06',
    'msg', 'Você já possui uma inscrição ativa nesta atividade.');
end;
$function$;

CREATE OR REPLACE FUNCTION public.cancelar_inscricao(p_inscricao uuid, p_origem text DEFAULT 'participante'::text, p_ator uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ins public.inscricao%rowtype;
  a public.atividade%rowtype;
  promovido public.inscricao%rowtype;
  v_recusa jsonb;
  v_origem text := p_origem;
begin
  select atividade_id into ins.atividade_id from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscrição não encontrada.');
  end if;

  select * into a from public.atividade where id = ins.atividade_id for update;
  select * into ins from public.inscricao where id = p_inscricao for update;

  v_recusa := public._ppads_autorizar_operacao_inscricao('cancelar', p_ator, ins.usuario_id, ins.atividade_id);
  if v_recusa is not null then return v_recusa; end if;
  if v_origem not in ('participante', 'admin') or v_origem is null then
    return jsonb_build_object('ok', false, 'msg', 'Origem de cancelamento inválida.');
  end if;
  -- Alunos nunca podem forçar cancelamento administrativo.
  if public._perfil(public._ppads_usuario_logado()) = 'aluno' then
    v_origem := 'participante';
  end if;

  if ins.status = 'cancelada' then
    return jsonb_build_object('ok', false, 'msg', 'Esta inscrição já está cancelada.');
  end if;
  if ins.status = 'concluida' then
    return jsonb_build_object('ok', false, 'msg', 'Não é possível cancelar uma participação concluída.');
  end if;
  if v_origem = 'participante' and a.permite_cancelamento is false then
    return jsonb_build_object('ok', false, 'msg', 'O organizador não permite cancelamento nesta atividade.');
  end if;

  update public.inscricao
     set status = 'cancelada', posicao = null, cancelada_em = now()
   where id = p_inscricao;
  perform public._reordenar_fila(a.id);

  if ins.status = 'confirmada' then
    promovido := public._promover_primeiro(a.id);
  end if;

  return jsonb_build_object('ok', true, 'msg', 'Inscrição cancelada.',
    'promovido_id', promovido.id, 'promovido_usuario_id', promovido.usuario_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.promover_inscricao(p_inscricao uuid, p_ator uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ins public.inscricao%rowtype;
  a public.atividade%rowtype;
  v_recusa jsonb;
begin
  select atividade_id into ins.atividade_id from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscrição não encontrada.');
  end if;
  select * into a from public.atividade where id = ins.atividade_id for update;
  select * into ins from public.inscricao where id = p_inscricao for update;

  v_recusa := public._ppads_autorizar_operacao_inscricao('promover', p_ator, ins.usuario_id, ins.atividade_id);
  if v_recusa is not null then return v_recusa; end if;

  if ins.status <> 'espera' then
    return jsonb_build_object('ok', false, 'msg', 'Só é possível promover quem está na fila de espera.');
  end if;
  if a.vagas is not null and public._ocupadas(a.id) >= a.vagas then
    return jsonb_build_object('ok', false, 'msg', 'Não há vagas livres para promover.');
  end if;

  update public.inscricao
     set status = 'confirmada', posicao = null, promovida_em = now()
   where id = p_inscricao;
  perform public._reordenar_fila(a.id);
  return jsonb_build_object('ok', true, 'msg', 'Inscrição promovida.');
end;
$function$;

CREATE OR REPLACE FUNCTION public.marcar_reconfirmacao(p_inscricoes uuid[], p_ator uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  n integer;
  v_usuario uuid := public._ppads_usuario_logado();
begin
  if v_usuario is null or (p_ator is not null and p_ator is distinct from v_usuario) or
     coalesce(public._perfil(v_usuario), '') not in ('professor', 'organizador') then
    raise exception 'Somente a organização pode pedir reconfirmação.' using errcode = '42501';
  end if;
  if p_inscricoes is null or cardinality(p_inscricoes) = 0 then return 0; end if;

  -- Cada inscrição deve existir e pertencer a evento autorizado para este operador.
  -- Professores gerenciam todas; organizadores somente eventos vinculados.
  if exists (
    select 1 from unnest(p_inscricoes) as solicitada(id)
    left join public.inscricao i on i.id = solicitada.id
    where i.id is null
       or not public._ppads_pode_operar_atividade(i.atividade_id)
  ) then
    raise exception 'Inscrição inexistente ou fora dos eventos autorizados.'
      using errcode = '42501';
  end if;

  update public.inscricao
     set reconfirmacao_pendente = true, remarcada_em = now()
   where id = any(p_inscricoes) and status in ('confirmada', 'espera');
  get diagnostics n = row_count;
  return n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.reconfirmar_inscricao(p_inscricao uuid, p_ator uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_dono uuid;
  v_recusa jsonb;
begin
  select usuario_id into v_dono from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscrição não encontrada.');
  end if;
  v_recusa := public._ppads_autorizar_operacao_inscricao('reconfirmar', p_ator, v_dono, (select i.atividade_id from public.inscricao i where i.id = p_inscricao));
  if v_recusa is not null then return v_recusa; end if;

  update public.inscricao
     set reconfirmacao_pendente = false, reconfirmada_em = now()
   where id = p_inscricao;
  return jsonb_build_object('ok', true);
end;
$function$;

-- Apenas usuários autenticados executam RPCs. Revoga também PUBLIC (herdado).
revoke all on function public.inscrever(uuid,uuid,timestamptz) from public, anon, authenticated;
revoke all on function public.cancelar_inscricao(uuid,text,uuid) from public, anon, authenticated;
revoke all on function public.promover_inscricao(uuid,uuid) from public, anon, authenticated;
revoke all on function public.marcar_reconfirmacao(uuid[],uuid) from public, anon, authenticated;
revoke all on function public.reconfirmar_inscricao(uuid,uuid) from public, anon, authenticated;
grant execute on function public.inscrever(uuid,uuid,timestamptz) to authenticated;
grant execute on function public.cancelar_inscricao(uuid,text,uuid) to authenticated;
grant execute on function public.promover_inscricao(uuid,uuid) to authenticated;
grant execute on function public.marcar_reconfirmacao(uuid[],uuid) to authenticated;
grant execute on function public.reconfirmar_inscricao(uuid,uuid) to authenticated;

-- Helpers apenas para chamadas internas de funções privilegiadas.
revoke all on function public._ppads_usuario_logado() from public, anon, authenticated;
revoke all on function public._ppads_pode_operar_atividade(uuid) from public, anon, authenticated;
revoke all on function public._ppads_autorizar_operacao_inscricao(text,uuid,uuid,uuid)
  from public, anon, authenticated;
revoke all on function public._autorizar_inscricao(text,uuid,uuid)
  from public, anon, authenticated;
revoke all on function public._perfil(uuid) from public, anon, authenticated;

-- Confere também permissões herdadas antes de confirmar a transação.
do $acl$
begin
  if exists (
    select 1
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('inscrever', 'cancelar_inscricao', 'promover_inscricao',
                        'marcar_reconfirmacao', 'reconfirmar_inscricao')
      and (has_function_privilege('anon', p.oid, 'EXECUTE')
        or not has_function_privilege('authenticated', p.oid, 'EXECUTE')
        or exists (
          select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
          where acl.grantee = 0 and acl.privilege_type = 'EXECUTE'
        ))
  ) then
    raise exception 'PPADS: privilégios efetivos das RPCs diferem do esperado.';
  end if;
end
$acl$;

commit;
