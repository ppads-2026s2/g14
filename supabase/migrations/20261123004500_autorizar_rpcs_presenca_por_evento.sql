-- Preserva os corpos instalados. Acrescenta autorização nas entradas públicas.
BEGIN;

DO $guard$
DECLARE
  alvo record;
  dono oid := (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = current_user);
BEGIN
  FOR alvo IN SELECT * FROM (VALUES
      ('registrar_presenca_inscrito', 'uuid,text,text,boolean', ARRAY['p_atividade','p_identificador','p_metodo','p_ignorar_janela']),
      ('validar_presenca_remota', 'uuid', ARRAY['p_presenca']),
      ('validar_todas_presencas_remotas', 'uuid', ARRAY['p_atividade']),
      ('remover_presenca_remota', 'uuid', ARRAY['p_presenca'])
  ) AS f(nome, tipos, argumentos) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_proc p
      WHERE p.oid = to_regprocedure(format('public.%I(%s)', alvo.nome, alvo.tipos))
        AND p.proowner = dono AND p.prosecdef AND p.prorettype = 'jsonb'::regtype
        AND p.proargnames = alvo.argumentos
    ) OR (SELECT count(*) FROM pg_catalog.pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname = alvo.nome) <> 1 THEN
      RAISE EXCEPTION 'PPADS: revise assinatura, overloads e proprietário da RPC %.', alvo.nome;
    END IF;
    IF EXISTS (
      SELECT 1 FROM pg_catalog.pg_depend d
      WHERE d.refclassid = 'pg_catalog.pg_proc'::regclass AND d.deptype = 'n'
        AND d.refobjid = to_regprocedure(format('public.%I(%s)', alvo.nome, alvo.tipos))
    ) THEN
      RAISE EXCEPTION 'PPADS: revise dependências que referenciam diretamente a RPC %.', alvo.nome;
    END IF;
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc WHERE proowner = dono AND
      oid = 'ppads_presenca_interna.pode_acessar_presenca(uuid,boolean,uuid)'::regprocedure
  ) THEN
    RAISE EXCEPTION 'PPADS: execute como proprietário do auxiliar de autorização.';
  END IF;
END
$guard$;

ALTER FUNCTION public.registrar_presenca_inscrito(uuid,text,text,boolean) SET SCHEMA ppads_presenca_interna;
REVOKE ALL ON FUNCTION ppads_presenca_interna.registrar_presenca_inscrito(uuid,text,text,boolean) FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.validar_presenca_remota(uuid) SET SCHEMA ppads_presenca_interna;
REVOKE ALL ON FUNCTION ppads_presenca_interna.validar_presenca_remota(uuid) FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.validar_todas_presencas_remotas(uuid) SET SCHEMA ppads_presenca_interna;
REVOKE ALL ON FUNCTION ppads_presenca_interna.validar_todas_presencas_remotas(uuid) FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.remover_presenca_remota(uuid) SET SCHEMA ppads_presenca_interna;
REVOKE ALL ON FUNCTION ppads_presenca_interna.remover_presenca_remota(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.registrar_presenca_inscrito(
  p_atividade uuid, p_identificador text, p_metodo text, p_ignorar_janela boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $rpc$
BEGIN
  IF NOT ppads_presenca_interna.pode_acessar_presenca(p_atividade, p_ignorar_janela) THEN
    IF p_ignorar_janela IS TRUE OR NOT EXISTS (
      SELECT 1 FROM public.usuario u
      JOIN public.inscricao i ON i.usuario_id = u.id
      WHERE u.auth_user_id = (SELECT auth.uid()) AND u.perfil = 'aluno'
        AND i.atividade_id = p_atividade AND btrim(COALESCE(p_identificador, '')) <> ''
        AND upper(btrim(p_identificador)) = upper(btrim(CASE p_metodo
          WHEN 'qr' THEN i.codigo_checkin
          WHEN 'nfc' THEN u.cracha
          WHEN 'manual' THEN u.identificacao_institucional
        END))
    ) THEN
      RETURN jsonb_build_object('ok', false, 'msg', 'Sem permissão para registrar presença nesta atividade ou ignorar a janela.');
    END IF;
  END IF;
  RETURN ppads_presenca_interna.registrar_presenca_inscrito(
    p_atividade, p_identificador, p_metodo, COALESCE(p_ignorar_janela, false)
  );
END
$rpc$;

CREATE FUNCTION public.validar_presenca_remota(p_presenca uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $rpc$
DECLARE
  atividade uuid;
BEGIN
  SELECT p.atividade_id INTO atividade FROM public.presenca p WHERE p.id = p_presenca;
  IF atividade IS NULL OR NOT ppads_presenca_interna.pode_acessar_presenca(atividade) THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Presença indisponível para este operador.');
  END IF;
  -- Mantém a mesma ordem de bloqueio do registro e da remoção instalados.
  PERFORM 1 FROM public.atividade a WHERE a.id = atividade FOR UPDATE;
  IF NOT FOUND OR NOT ppads_presenca_interna.pode_acessar_presenca(atividade) THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Presença indisponível para este operador.');
  END IF;
  PERFORM 1 FROM public.presenca p WHERE p.id = p_presenca AND p.atividade_id = atividade FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Presença indisponível para este operador.');
  END IF;
  RETURN ppads_presenca_interna.validar_presenca_remota(p_presenca);
END
$rpc$;

CREATE FUNCTION public.remover_presenca_remota(p_presenca uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $rpc$
DECLARE
  atividade uuid;
BEGIN
  SELECT p.atividade_id INTO atividade FROM public.presenca p WHERE p.id = p_presenca;
  IF atividade IS NULL OR NOT ppads_presenca_interna.pode_acessar_presenca(atividade) THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Presença indisponível para este operador.');
  END IF;
  -- Mantém a mesma ordem de bloqueio do registro e da remoção instalados.
  PERFORM 1 FROM public.atividade a WHERE a.id = atividade FOR UPDATE;
  IF NOT FOUND OR NOT ppads_presenca_interna.pode_acessar_presenca(atividade) THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Presença indisponível para este operador.');
  END IF;
  PERFORM 1 FROM public.presenca p WHERE p.id = p_presenca AND p.atividade_id = atividade FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Presença indisponível para este operador.');
  END IF;
  RETURN ppads_presenca_interna.remover_presenca_remota(p_presenca);
END
$rpc$;

CREATE FUNCTION public.validar_todas_presencas_remotas(p_atividade uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $rpc$
BEGIN
  IF NOT ppads_presenca_interna.pode_acessar_presenca(p_atividade) THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Sem permissão para validar presenças nesta atividade.');
  END IF;
  RETURN ppads_presenca_interna.validar_todas_presencas_remotas(p_atividade);
END
$rpc$;

REVOKE ALL ON FUNCTION public.registrar_presenca_inscrito(uuid,text,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_presenca_inscrito(uuid,text,text,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.validar_presenca_remota(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validar_presenca_remota(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.validar_todas_presencas_remotas(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validar_todas_presencas_remotas(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.remover_presenca_remota(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remover_presenca_remota(uuid) TO authenticated;

COMMIT;
