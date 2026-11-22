-- PPADS G14 — 2026-11-22 — Etapa 1 de endurecimento de autorizacao.
--
-- ATENCAO: aplica restricoes de escrita e protege RPCs. NAO restringe ainda
-- SELECT de usuario/inscricao, pois js/infra/sincronizacao.js faz SELECT * de
-- ambas e constroi um espelho do banco; uma alteracao abrupta quebraria fluxos.
-- Executar em projeto de teste/apos backup e consulta do roteiro de auditoria.
-- Presume as migracoes 20260928, 20260929 e 20261025 ja aplicadas.
-- Presume public.usuario.auth_user_id preenchido e protegido contra alteracao.
-- Funcao de presenca existente em outro script nao e modificada aqui.
--
-- Regra de negocio aplicada aos RPCs:
-- - aluno se inscreve e cancela/reconfirma somente as proprias inscricoes;
-- - professor opera inscricoes de todas as atividades;
-- - organizador opera inscricoes somente de eventos a que esta vinculado;
-- - o horario de inscricao passa a ser o do servidor (ignora p_agora enviado pelo cliente).
--
-- A operacao e transacional. Em falha, o banco executa rollback automatico.

begin;

-- Falhar explicitamente se a estrutura necessaria ainda nao existir.
do $$
begin
  if to_regclass('public.usuario') is null
     or to_regclass('public.evento') is null
     or to_regclass('public.atividade') is null
     or to_regclass('public.evento_organizador') is null
     or to_regclass('public.inscricao') is null then
    raise exception 'PPADS: tabelas necessarias ausentes; verificar migrations anteriores.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'usuario' and column_name = 'auth_user_id'
  ) then
    raise exception 'PPADS: public.usuario.auth_user_id ausente. Vincular Supabase Auth antes desta migration.';
  end if;
end;
$$;

-- 1) Fechar INSERT publico em entidades administrativas.
alter table public.evento enable row level security;
alter table public.atividade enable row level security;
alter table public.evento_organizador enable row level security;

drop policy if exists "Permitir insert em evento" on public.evento;
drop policy if exists "Permitir insert em atividade" on public.atividade;
drop policy if exists "Permitir insert em evento" on public.evento_organizador;

drop policy if exists ppads_evento_insert_professor on public.evento;
create policy ppads_evento_insert_professor on public.evento
  for insert to authenticated with check (
    exists (
      select 1 from public.usuario u
      where u.auth_user_id = (select auth.uid()) and u.perfil = 'professor'
    )
  );

drop policy if exists ppads_atividade_insert_professor on public.atividade;
create policy ppads_atividade_insert_professor on public.atividade
  for insert to authenticated with check (
    exists (
      select 1 from public.usuario u
      where u.auth_user_id = (select auth.uid()) and u.perfil = 'professor'
    )
  );

drop policy if exists ppads_evento_org_insert_equipe on public.evento_organizador;
create policy ppads_evento_org_insert_equipe on public.evento_organizador
  for insert to authenticated with check (
    exists (
      select 1 from public.usuario u
      where u.auth_user_id = (select auth.uid())
        and (
          u.perfil = 'professor'
          or (u.perfil = 'organizador' and exists (
            select 1 from public.evento_organizador vinculo
            where vinculo.evento_id = evento_organizador.evento_id
              and vinculo.usuario_id = u.id
          ))
        )
    )
  );

-- A auditoria apresentada tinha apenas as politicas antigas acima. Se surgiram
-- outras politicas permissivas de INSERT/ALL, parar em vez de supor seguranca.
do $$
begin
  if exists (
    select 1 from pg_policies p
    where p.schemaname = 'public'
      and p.tablename in ('evento', 'atividade', 'evento_organizador')
      and p.cmd in ('INSERT', 'ALL')
      and p.policyname not in (
        'ppads_evento_insert_professor',
        'ppads_atividade_insert_professor',
        'ppads_evento_org_insert_equipe'
      )
  ) then
    raise exception 'PPADS: existe outra politica de INSERT/ALL. Revisar antes de aplicar.';
  end if;
end;
$$;

-- Mesmo se existirem GRANTs antigos, a politica acima bloqueia anon.
-- Reduzir adicionalmente o privilegio de INSERT do papel anon.
revoke insert on public.evento, public.atividade, public.evento_organizador
  from public, anon;
grant insert on public.evento, public.atividade, public.evento_organizador
  to authenticated;

-- 2) Identidade e escopo do operador, conferidos pelo banco.
-- Apenas a pessoa ligada ao auth.uid pode solicitar uma inscricao propria.
create or replace function public._ppads_usuario_logado()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select u.id
  from public.usuario u
  where u.auth_user_id = (select auth.uid())
  limit 1;
$$;

-- Professores podem operar todas as atividades; organizadores somente
-- as atividades dos eventos aos quais estao vinculados.
create or replace function public._ppads_pode_operar_atividade(p_atividade uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.atividade a
    join public.usuario u on u.auth_user_id = (select auth.uid())
    where a.id = p_atividade
      and (u.perfil = 'professor'
        or (u.perfil = 'organizador' and exists (
          select 1 from public.evento_organizador eo
          where eo.evento_id = a.evento_id and eo.usuario_id = u.id
        )))
  );
$$;

revoke execute on function public._ppads_usuario_logado() from public, anon, authenticated;
revoke execute on function public._ppads_pode_operar_atividade(uuid) from public, anon, authenticated;
-- Sem GRANT: somente wrappers com privilegios elevados podem chamar helpers.

-- 3) Preservar as regras/transacoes SQL originais da migration 20261025,
-- renomeando-as para implementacoes internas nao expostas ao cliente.
-- Protege re-execucao: se a versao interna ja existe, nao renomeia novamente.
do $$
begin
  if to_regprocedure('public._ppads_inscrever_core(uuid,uuid,timestamp with time zone)') is null then
    if to_regprocedure('public.inscrever(uuid,uuid,timestamp with time zone)') is null then
      raise exception 'PPADS: funcao public.inscrever(uuid,uuid,timestamptz) nao encontrada';
    end if;
    execute 'alter function public.inscrever(uuid,uuid,timestamptz) rename to _ppads_inscrever_core;';
  end if;
  if to_regprocedure('public._ppads_cancelar_inscricao_core(uuid,text)') is null then
    if to_regprocedure('public.cancelar_inscricao(uuid,text)') is null then
      raise exception 'PPADS: public.cancelar_inscricao(uuid,text) nao encontrada';
    end if;
    execute 'alter function public.cancelar_inscricao(uuid,text) rename to _ppads_cancelar_inscricao_core;';
  end if;
  if to_regprocedure('public._ppads_promover_inscricao_core(uuid)') is null then
    if to_regprocedure('public.promover_inscricao(uuid)') is null then
      raise exception 'PPADS: public.promover_inscricao(uuid) nao encontrada';
    end if;
    execute 'alter function public.promover_inscricao(uuid) rename to _ppads_promover_inscricao_core;';
  end if;
  if to_regprocedure('public._ppads_marcar_reconfirmacao_core(uuid[])') is null then
    if to_regprocedure('public.marcar_reconfirmacao(uuid[])') is null then
      raise exception 'PPADS: public.marcar_reconfirmacao(uuid[]) nao encontrada';
    end if;
    execute 'alter function public.marcar_reconfirmacao(uuid[]) rename to _ppads_marcar_reconfirmacao_core;';
  end if;
  if to_regprocedure('public._ppads_reconfirmar_inscricao_core(uuid)') is null then
    if to_regprocedure('public.reconfirmar_inscricao(uuid)') is null then
      raise exception 'PPADS: public.reconfirmar_inscricao(uuid) nao encontrada';
    end if;
    execute 'alter function public.reconfirmar_inscricao(uuid) rename to _ppads_reconfirmar_inscricao_core;';
  end if;
end;
$$;

-- Fechar TODO acesso direto as implementacoes originais.
revoke execute on function public._ppads_inscrever_core(uuid,uuid,timestamptz)
  from public, anon, authenticated;
revoke execute on function public._ppads_cancelar_inscricao_core(uuid,text)
  from public, anon, authenticated;
revoke execute on function public._ppads_promover_inscricao_core(uuid)
  from public, anon, authenticated;
revoke execute on function public._ppads_marcar_reconfirmacao_core(uuid[])
  from public, anon, authenticated;
revoke execute on function public._ppads_reconfirmar_inscricao_core(uuid)
  from public, anon, authenticated;

-- 4) Novas funcoes publicas: mesma assinatura para manter o JavaScript atual.
create or replace function public.inscrever(
  p_atividade uuid, p_usuario uuid, p_agora timestamptz default now()
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_usuario is distinct from public._ppads_usuario_logado() then
    return jsonb_build_object('ok', false, 'msg', 'So e permitido inscrever a propria conta autenticada.');
  end if;
  -- Nao usar p_agora fornecido pelo navegador: evita contornar prazo/encerramento.
  return public._ppads_inscrever_core(p_atividade, p_usuario, now());
end;
$$;

create or replace function public.cancelar_inscricao(
  p_inscricao uuid, p_origem text default 'participante'
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_usuario uuid := public._ppads_usuario_logado();
  v_ins public.inscricao%rowtype;
begin
  if v_usuario is null then
    return jsonb_build_object('ok', false, 'msg', 'E necessario estar autenticado.');
  end if;
  if p_origem is null or p_origem not in ('participante', 'admin') then
    return jsonb_build_object('ok', false, 'msg', 'Origem de cancelamento invalida.');
  end if;
  select * into v_ins from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscricao nao encontrada.');
  end if;
  if p_origem = 'participante' and v_ins.usuario_id is distinct from v_usuario then
    return jsonb_build_object('ok', false, 'msg', 'Voce so pode cancelar a propria inscricao.');
  end if;
  if p_origem = 'admin' and not public._ppads_pode_operar_atividade(v_ins.atividade_id) then
    return jsonb_build_object('ok', false, 'msg', 'Sem permissao para cancelar essa inscricao.');
  end if;
  return public._ppads_cancelar_inscricao_core(p_inscricao, p_origem);
end;
$$;

create or replace function public.promover_inscricao(p_inscricao uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_atividade uuid;
begin
  if public._ppads_usuario_logado() is null then
    return jsonb_build_object('ok', false, 'msg', 'E necessario estar autenticado.');
  end if;
  select atividade_id into v_atividade from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscricao nao encontrada.');
  end if;
  if not public._ppads_pode_operar_atividade(v_atividade) then
    return jsonb_build_object('ok', false, 'msg', 'Sem permissao para promover inscricao.');
  end if;
  return public._ppads_promover_inscricao_core(p_inscricao);
end;
$$;

create or replace function public.marcar_reconfirmacao(p_inscricoes uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_total integer;
  v_autorizadas integer;
begin
  if public._ppads_usuario_logado() is null then
    raise exception 'E necessario estar autenticado.' using errcode = '42501';
  end if;
  v_total := coalesce(array_length(p_inscricoes, 1), 0);
  if v_total = 0 then return 0; end if;
  if v_total > 1000 or array_position(p_inscricoes, null) is not null then
    raise exception 'Lista de reconfirmacoes invalida.' using errcode = '22023';
  end if;
  -- Nao permitir atualizacao parcial: todos os IDs distintos devem pertencer
  -- a atividades que o solicitante pode gerenciar.
  if (select count(distinct x.id) from unnest(p_inscricoes) as x(id)) <> v_total then
    raise exception 'IDs de inscricoes duplicados.' using errcode = '22023';
  end if;
  select count(*) into v_autorizadas
  from public.inscricao i
  where i.id = any(p_inscricoes)
    and public._ppads_pode_operar_atividade(i.atividade_id);
  if v_autorizadas <> v_total then
    raise exception 'Sem permissao para uma ou mais inscricoes.' using errcode = '42501';
  end if;
  return public._ppads_marcar_reconfirmacao_core(p_inscricoes);
end;
$$;

create or replace function public.reconfirmar_inscricao(p_inscricao uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_usuario uuid := public._ppads_usuario_logado();
  v_dono uuid;
begin
  if v_usuario is null then
    return jsonb_build_object('ok', false, 'msg', 'E necessario estar autenticado.');
  end if;
  select usuario_id into v_dono from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscricao nao encontrada.');
  end if;
  if v_usuario is distinct from v_dono then
    return jsonb_build_object('ok', false, 'msg', 'Voce so pode reconfirmar a propria inscricao.');
  end if;
  return public._ppads_reconfirmar_inscricao_core(p_inscricao);
end;
$$;

-- Exposicao explicita: cliente so chama os wrappers, nao as implementacoes.
revoke execute on function public.inscrever(uuid,uuid,timestamptz) from public, anon, authenticated;
revoke execute on function public.cancelar_inscricao(uuid,text) from public, anon, authenticated;
revoke execute on function public.promover_inscricao(uuid) from public, anon, authenticated;
revoke execute on function public.marcar_reconfirmacao(uuid[]) from public, anon, authenticated;
revoke execute on function public.reconfirmar_inscricao(uuid) from public, anon, authenticated;

grant execute on function public.inscrever(uuid,uuid,timestamptz) to authenticated;
grant execute on function public.cancelar_inscricao(uuid,text) to authenticated;
grant execute on function public.promover_inscricao(uuid) to authenticated;
grant execute on function public.marcar_reconfirmacao(uuid[]) to authenticated;
grant execute on function public.reconfirmar_inscricao(uuid) to authenticated;

commit;

-- Atualiza metadados de RPC no PostgREST apos as mudancas de nomes/assinaturas.
notify pgrst, 'reload schema';

-- NAO CONCLUI A AUDITORIA:
-- 1. SELECT em public.usuario/public.inscricao permanece aberto (dados pessoais / QR).
-- 2. Sincronizacao client-side faz upsert/delete em usuario/evento/etc e precisa
--    ser redesenhada antes de fechar leitura e implementar UPDATE/DELETE RLS.
-- 3. RPCs de presenca e outras funcoes fora do ZIP precisam ser auditadas.
-- 4. Roles precisam ser imutaveis para o proprio usuario inclusive via RPCs.
