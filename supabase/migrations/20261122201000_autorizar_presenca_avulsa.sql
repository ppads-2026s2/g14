-- Preserva a implementação instalada e acrescenta autorização apenas ao check-in avulso.
BEGIN;

CREATE SCHEMA ppads_presenca_interna;
REVOKE ALL ON SCHEMA ppads_presenca_interna FROM PUBLIC, anon, authenticated;

DO $guard$
DECLARE
  funcao oid := 'public.registrar_presenca_avulso(uuid,text,text,text,boolean)'::regprocedure;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    WHERE p.oid = funcao AND p.prosecdef AND p.prorettype = 'jsonb'::regtype
      AND p.proowner = (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = current_user)
      AND p.proargnames = ARRAY['p_atividade','p_nome','p_email','p_ra','p_ignorar_janela']
  ) THEN
    RAISE EXCEPTION 'PPADS: confira assinatura e execute como proprietário da RPC de presença avulsa.';
  END IF;
  IF (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'registrar_presenca_avulso') <> 1 THEN
    RAISE EXCEPTION 'PPADS: revise os overloads da RPC de presença avulsa.';
  END IF;
END
$guard$;

ALTER FUNCTION public.registrar_presenca_avulso(uuid,text,text,text,boolean)
  SET SCHEMA ppads_presenca_interna;
REVOKE ALL ON FUNCTION ppads_presenca_interna.registrar_presenca_avulso(uuid,text,text,text,boolean)
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.registrar_presenca_avulso(
  p_atividade uuid, p_nome text, p_email text DEFAULT NULL,
  p_ra text DEFAULT NULL, p_ignorar_janela boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $rpc$
DECLARE
  ator uuid := auth.uid();
  id_ator uuid;
  perfil text;
BEGIN
  IF ator IS NOT NULL THEN
    SELECT u.id, u.perfil::text INTO id_ator, perfil
    FROM public.usuario u WHERE u.auth_user_id = ator;
  END IF;
  IF perfil IS NULL OR perfil NOT IN ('professor', 'organizador') THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Sem permissão para registrar presença avulsa.');
  END IF;
  IF perfil = 'organizador' AND NOT EXISTS (
    SELECT 1 FROM public.atividade a
    JOIN public.evento_organizador eo ON eo.evento_id = a.evento_id
    WHERE a.id = p_atividade AND eo.usuario_id = id_ator
  ) THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Organizador sem vínculo com o evento desta atividade.');
  END IF;
  IF p_ignorar_janela IS TRUE AND perfil <> 'professor' THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Somente professores podem ignorar a janela da presença avulsa.');
  END IF;
  RETURN ppads_presenca_interna.registrar_presenca_avulso(
    p_atividade, p_nome, p_email, p_ra, COALESCE(p_ignorar_janela, false)
  );
END
$rpc$;

REVOKE ALL ON FUNCTION public.registrar_presenca_avulso(uuid,text,text,text,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_presenca_avulso(uuid,text,text,text,boolean)
  TO authenticated;

COMMIT;
