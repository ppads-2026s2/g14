-- Inscrições: permissão por perfil no banco e conflito de horário.
-- Rode DEPOIS de 20261025_inscricoes.sql. Pode ser executado mais de uma vez.
--
--   * permissão: toda função recebe p_ator (quem está operando). Aluno só mexe na própria
--                inscrição; professor/organizador operam qualquer uma; promover da fila é só
--                da organização. Sem ator, ou sem perfil válido, a operação é recusada.
--   * horário:   o aluno não pode ter inscrição ativa (confirmada ou na fila) em duas
--                atividades que se sobrepõem. O usuário é travado (FOR UPDATE) para que duas
--                inscrições simultâneas dele não escapem da checagem.
--
-- Limite do protótipo: o login é do próprio app (não há auth.uid() do Supabase), então p_ator
-- vem do cliente. A regra fica centralizada no banco, mas a identidade não é comprovada por ele;
-- com Supabase Auth, basta trocar p_ator por auth.uid() nestas funções.

begin;

-- As assinaturas mudaram (novo p_ator): remove as antigas para não ficarem sobrecargas.
drop function if exists public.inscrever(uuid, uuid, timestamptz);
drop function if exists public.cancelar_inscricao(uuid, text);
drop function if exists public.promover_inscricao(uuid);
drop function if exists public.reconfirmar_inscricao(uuid);
drop function if exists public.marcar_reconfirmacao(uuid[]);

-- ------------------------------------------------------------------
-- Auxiliares (não expostas)
-- ------------------------------------------------------------------
create or replace function public._perfil(p_usuario uuid)
returns text language sql stable as $$
  select perfil from public.usuario
  where id = p_usuario and perfil in ('aluno', 'professor', 'organizador');
$$;

-- null = autorizado; senão, o jsonb de recusa.
create or replace function public._autorizar_inscricao(p_acao text, p_ator uuid, p_dono uuid)
returns jsonb language plpgsql stable as $$
declare
  v_perfil text := public._perfil(p_ator);
begin
  if v_perfil is null then
    return jsonb_build_object('ok', false, 'rn', 'PERM', 'msg', 'Seu perfil não permite operar inscrições.');
  end if;
  if v_perfil in ('professor', 'organizador') then return null; end if;
  if p_acao = 'promover' then
    return jsonb_build_object('ok', false, 'rn', 'PERM',
      'msg', 'Somente a organização pode promover alguém da fila de espera.');
  end if;
  if p_ator is distinct from p_dono then
    return jsonb_build_object('ok', false, 'rn', 'PERM', 'msg',
      case when p_acao = 'inscrever' then 'Você só pode se inscrever em seu próprio nome.'
           else 'Esta inscrição não pertence a você.' end);
  end if;
  return null;
end $$;

-- ------------------------------------------------------------------
-- inscrever
-- ------------------------------------------------------------------
create or replace function public.inscrever(
  p_atividade uuid, p_usuario uuid, p_agora timestamptz default now(), p_ator uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a public.atividade%rowtype;
  nova public.inscricao%rowtype;
  v_pos integer;
  v_recusa jsonb;
  c public.atividade%rowtype;
begin
  v_recusa := public._autorizar_inscricao('inscrever', p_ator, p_usuario);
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
end $$;

-- ------------------------------------------------------------------
-- cancelar_inscricao
-- p_origem 'admin' só vale para a equipe; para o aluno vale sempre a regra do participante.
-- ------------------------------------------------------------------
create or replace function public.cancelar_inscricao(
  p_inscricao uuid, p_origem text default 'participante', p_ator uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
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

  v_recusa := public._autorizar_inscricao('cancelar', p_ator, ins.usuario_id);
  if v_recusa is not null then return v_recusa; end if;
  if public._perfil(p_ator) = 'aluno' then v_origem := 'participante'; end if;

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
end $$;

-- ------------------------------------------------------------------
-- promover_inscricao: promoção manual, só pela organização (exige vaga livre)
-- ------------------------------------------------------------------
create or replace function public.promover_inscricao(p_inscricao uuid, p_ator uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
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

  v_recusa := public._autorizar_inscricao('promover', p_ator, ins.usuario_id);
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
end $$;

-- ------------------------------------------------------------------
-- Reconfirmação após remarcação
-- ------------------------------------------------------------------
-- marcar: feito pela equipe ao remarcar a atividade
create or replace function public.marcar_reconfirmacao(p_inscricoes uuid[], p_ator uuid default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if coalesce(public._perfil(p_ator), '') not in ('professor', 'organizador') then
    raise exception 'Somente a organização pode pedir reconfirmação.' using errcode = '42501';
  end if;
  update public.inscricao
     set reconfirmacao_pendente = true, remarcada_em = now()
   where id = any(p_inscricoes) and status in ('confirmada', 'espera');
  get diagnostics n = row_count;
  return n;
end $$;

-- reconfirmar: o próprio aluno (ou a equipe)
create or replace function public.reconfirmar_inscricao(p_inscricao uuid, p_ator uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_dono uuid;
  v_recusa jsonb;
begin
  select usuario_id into v_dono from public.inscricao where id = p_inscricao;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Inscrição não encontrada.');
  end if;
  v_recusa := public._autorizar_inscricao('reconfirmar', p_ator, v_dono);
  if v_recusa is not null then return v_recusa; end if;

  update public.inscricao
     set reconfirmacao_pendente = false, reconfirmada_em = now()
   where id = p_inscricao;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------
-- Permissões de execução
-- ------------------------------------------------------------------
revoke all on function public._perfil(uuid)                          from public, anon, authenticated;
revoke all on function public._autorizar_inscricao(text, uuid, uuid) from public, anon, authenticated;

revoke all on function public.inscrever(uuid, uuid, timestamptz, uuid)    from public;
revoke all on function public.cancelar_inscricao(uuid, text, uuid)        from public;
revoke all on function public.promover_inscricao(uuid, uuid)              from public;
revoke all on function public.marcar_reconfirmacao(uuid[], uuid)          from public;
revoke all on function public.reconfirmar_inscricao(uuid, uuid)           from public;
grant execute on function public.inscrever(uuid, uuid, timestamptz, uuid) to anon, authenticated;
grant execute on function public.cancelar_inscricao(uuid, text, uuid)     to anon, authenticated;
grant execute on function public.promover_inscricao(uuid, uuid)           to anon, authenticated;
grant execute on function public.marcar_reconfirmacao(uuid[], uuid)       to anon, authenticated;
grant execute on function public.reconfirmar_inscricao(uuid, uuid)        to anon, authenticated;

-- Supabase: recarrega o cache do PostgREST para enxergar as novas assinaturas.
notify pgrst, 'reload schema';

commit;
