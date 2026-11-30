-- PPADS G14: protege cancelamento após término da atividade ou presença registrada.
-- Migration incremental: NÃO reaplicar migrations anteriores, especialmente
-- 20261122_politicas_escrita.sql. Executar somente após homologação.
BEGIN;

DO $guard$
BEGIN
  IF to_regprocedure('public.cancelar_inscricao(uuid,text,uuid)') IS NULL
     OR to_regclass('public.presenca') IS NULL THEN
    RAISE EXCEPTION 'PPADS: RPC cancelar_inscricao ou tabela presenca ausente.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='atividade' AND column_name='data_fim'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='presenca' AND column_name='inscricao_id'
  ) THEN
    RAISE EXCEPTION 'PPADS: colunas esperadas para cancelamento não existem.';
  END IF;
END;
$guard$;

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

  -- Uma presença registrada impede o cancelamento, mesmo ainda não validada.
  -- Considerar tanto o vínculo direto com a inscrição quanto atividade+usuário.
  if exists (
    select 1 from public.presenca p
    where p.inscricao_id = p_inscricao
       or (p.atividade_id = ins.atividade_id and p.usuario_id = ins.usuario_id)
  ) then
    return jsonb_build_object('ok', false, 'msg', 'Não é possível cancelar: já existe presença registrada.');
  end if;

  -- Aluno não pode cancelar atividade encerrada por data ou por status.
  -- O relógio do banco prevalece sobre qualquer data simulada no navegador.
  if v_origem = 'participante' and (
    a.data_fim is null or a.data_fim <= now()
    or a.status in ('encerrada', 'realizada', 'cancelada', 'rascunho')
  ) then
    return jsonb_build_object('ok', false, 'msg', 'O prazo para cancelar esta inscrição já terminou.');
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

COMMIT;
