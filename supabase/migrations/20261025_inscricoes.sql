-- Inscrições, fila de espera e controle de capacidade no banco.
--
-- Garantias dadas pelo banco (e não só pela interface):
--   * duplicidade: índice único parcial impede duas inscrições ativas do mesmo aluno na atividade;
--   * capacidade:  a atividade é travada (FOR UPDATE) durante a operação, então duas pessoas
--                  disputando a última vaga são atendidas uma de cada vez;
--   * fila:        posição, promoção automática e renumeração acontecem na mesma transação.
--
-- O front-end não escreve em public.inscricao: ele chama as funções abaixo via supabase.rpc().
-- Requer as colunas de public.atividade usadas pelo app (vagas, fila_habilitada,
-- permite_cancelamento, status, data_fim).

begin;

create table if not exists public.inscricao (
  id                     uuid primary key default gen_random_uuid(),
  legacy_id              text,
  atividade_id           uuid not null references public.atividade(id) on delete cascade,
  usuario_id             uuid not null references public.usuario(id)   on delete cascade,
  status                 text not null
                           check (status in ('confirmada', 'espera', 'cancelada', 'concluida')),
  posicao                integer check (posicao is null or posicao > 0),
  codigo_checkin         text not null,
  criada_em              timestamptz not null default now(),
  cancelada_em           timestamptz,
  promovida_em           timestamptz,
  reconfirmacao_pendente boolean not null default false,
  reconfirmada_em        timestamptz,
  remarcada_em           timestamptz,
  -- só quem está na fila tem posição
  constraint chk_inscricao_posicao check ((status = 'espera') = (posicao is not null))
);

-- RN06: no máximo uma inscrição ativa por aluno em cada atividade (cancelada não conta).
create unique index if not exists inscricao_ativa_uidx
  on public.inscricao (atividade_id, usuario_id)
  where status in ('confirmada', 'espera', 'concluida');

create unique index if not exists inscricao_legacy_id_uidx
  on public.inscricao (legacy_id) where legacy_id is not null;
create unique index if not exists inscricao_codigo_checkin_uidx
  on public.inscricao (codigo_checkin);
create index if not exists inscricao_atividade_status_idx
  on public.inscricao (atividade_id, status);
create index if not exists inscricao_usuario_idx
  on public.inscricao (usuario_id);

-- ------------------------------------------------------------------
-- Permissões: leitura aberta; escrita somente pelas funções (security definer).
-- ------------------------------------------------------------------
alter table public.inscricao enable row level security;

drop policy if exists inscricao_leitura on public.inscricao;
create policy inscricao_leitura on public.inscricao
  for select to anon, authenticated using (true);

revoke all on public.inscricao from anon, authenticated;
grant select on public.inscricao to anon, authenticated;

-- ------------------------------------------------------------------
-- Funções auxiliares (não expostas)
-- ------------------------------------------------------------------
create or replace function public._codigo_checkin()
returns text language plpgsql volatile as $$
declare
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  s text;
  tentativa int := 0;
begin
  loop
    s := '';
    for i in 1..8 loop
      s := s || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1);
    end loop;
    s := 'FCI-' || substr(s, 1, 4) || '-' || substr(s, 5, 4);
    exit when not exists (select 1 from public.inscricao where codigo_checkin = s);
    tentativa := tentativa + 1;
    if tentativa > 20 then raise exception 'Não foi possível gerar um código de check-in único.'; end if;
  end loop;
  return s;
end $$;

-- Renumera a fila de espera de uma atividade (1, 2, 3...) preservando a ordem.
create or replace function public._reordenar_fila(p_atividade uuid)
returns void language sql as $$
  with r as (
    select id, row_number() over (order by posicao, criada_em, id) as nova
    from public.inscricao
    where atividade_id = p_atividade and status = 'espera'
  )
  update public.inscricao i set posicao = r.nova
  from r where i.id = r.id and i.posicao is distinct from r.nova;
$$;

-- Vagas ocupadas (confirmadas + concluídas). Chamar com a atividade já travada.
create or replace function public._ocupadas(p_atividade uuid)
returns integer language sql stable as $$
  select count(*)::int from public.inscricao
  where atividade_id = p_atividade and status in ('confirmada', 'concluida');
$$;

-- Promove o primeiro da fila se houver vaga. Retorna a inscrição promovida (ou null).
create or replace function public._promover_primeiro(p_atividade uuid)
returns public.inscricao language plpgsql as $$
declare
  a public.atividade%rowtype;
  prim public.inscricao%rowtype;
begin
  select * into a from public.atividade where id = p_atividade;
  if a.vagas is not null and public._ocupadas(p_atividade) >= a.vagas then return null; end if;

  select * into prim from public.inscricao
  where atividade_id = p_atividade and status = 'espera'
  order by posicao, criada_em, id limit 1;
  if not found then return null; end if;

  update public.inscricao
     set status = 'confirmada', posicao = null, promovida_em = now()
   where id = prim.id
  returning * into prim;
  perform public._reordenar_fila(p_atividade);
  return prim;
end $$;

-- ------------------------------------------------------------------
-- inscrever: confirma (há vaga) ou coloca na fila (lotada e fila habilitada)
-- p_agora: relógio do app (o protótipo permite simular a data); padrão = hora do servidor.
-- ------------------------------------------------------------------
create or replace function public.inscrever(
  p_atividade uuid, p_usuario uuid, p_agora timestamptz default now()
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a public.atividade%rowtype;
  nova public.inscricao%rowtype;
  v_pos integer;
begin
  -- trava a atividade: serializa quem disputa as mesmas vagas
  select * into a from public.atividade where id = p_atividade for update;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Atividade não encontrada.');
  end if;
  if not exists (select 1 from public.usuario where id = p_usuario) then
    return jsonb_build_object('ok', false, 'msg', 'Usuário não encontrado.');
  end if;

  if a.status in ('encerrada', 'realizada', 'cancelada', 'rascunho') or a.data_fim < p_agora then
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
  -- rede de segurança: o índice único barrou uma duplicidade
  return jsonb_build_object('ok', false, 'rn', 'RN06',
    'msg', 'Você já possui uma inscrição ativa nesta atividade.');
end $$;

-- ------------------------------------------------------------------
-- cancelar_inscricao: cancela e, se liberou vaga, promove o primeiro da fila (RN04/RN05)
-- p_origem: 'participante' (respeita permite_cancelamento) ou 'admin'
-- ------------------------------------------------------------------
create or replace function public.cancelar_inscricao(
  p_inscricao uuid, p_origem text default 'participante'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ins public.inscricao%rowtype;
  a public.atividade%rowtype;
  promovido public.inscricao%rowtype;
begin
  select atividade_id into ins.atividade_id from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscrição não encontrada.');
  end if;

  -- mesma ordem de trava em todas as funções (atividade primeiro), evitando deadlock
  select * into a from public.atividade where id = ins.atividade_id for update;
  select * into ins from public.inscricao where id = p_inscricao for update;

  if ins.status = 'cancelada' then
    return jsonb_build_object('ok', false, 'msg', 'Esta inscrição já está cancelada.');
  end if;
  if ins.status = 'concluida' then
    return jsonb_build_object('ok', false, 'msg', 'Não é possível cancelar uma participação concluída.');
  end if;
  if p_origem = 'participante' and a.permite_cancelamento is false then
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
end $$;

-- ------------------------------------------------------------------
-- promover_inscricao: promoção manual pela organização (exige vaga livre)
-- ------------------------------------------------------------------
create or replace function public.promover_inscricao(p_inscricao uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ins public.inscricao%rowtype;
  a public.atividade%rowtype;
begin
  select atividade_id into ins.atividade_id from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscrição não encontrada.');
  end if;
  select * into a from public.atividade where id = ins.atividade_id for update;
  select * into ins from public.inscricao where id = p_inscricao for update;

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
end $$;

-- ------------------------------------------------------------------
-- Reconfirmação após remarcação
-- ------------------------------------------------------------------
create or replace function public.marcar_reconfirmacao(p_inscricoes uuid[])
returns integer
language sql security definer set search_path = public as $$
  with u as (
    update public.inscricao
       set reconfirmacao_pendente = true, remarcada_em = now()
     where id = any(p_inscricoes) and status in ('confirmada', 'espera')
    returning 1)
  select count(*)::int from u;
$$;

create or replace function public.reconfirmar_inscricao(p_inscricao uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update public.inscricao
     set reconfirmacao_pendente = false, reconfirmada_em = now()
   where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscrição não encontrada.');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Só as funções públicas ficam executáveis pelo front-end; as auxiliares não.
revoke all on function public._codigo_checkin()            from public, anon, authenticated;
revoke all on function public._reordenar_fila(uuid)        from public, anon, authenticated;
revoke all on function public._ocupadas(uuid)              from public, anon, authenticated;
revoke all on function public._promover_primeiro(uuid)     from public, anon, authenticated;

revoke all on function public.inscrever(uuid, uuid, timestamptz)     from public;
revoke all on function public.cancelar_inscricao(uuid, text)         from public;
revoke all on function public.promover_inscricao(uuid)               from public;
revoke all on function public.marcar_reconfirmacao(uuid[])           from public;
revoke all on function public.reconfirmar_inscricao(uuid)            from public;
grant execute on function public.inscrever(uuid, uuid, timestamptz)  to anon, authenticated;
grant execute on function public.cancelar_inscricao(uuid, text)      to anon, authenticated;
grant execute on function public.promover_inscricao(uuid)            to anon, authenticated;
grant execute on function public.marcar_reconfirmacao(uuid[])        to anon, authenticated;
grant execute on function public.reconfirmar_inscricao(uuid)         to anon, authenticated;

commit;
