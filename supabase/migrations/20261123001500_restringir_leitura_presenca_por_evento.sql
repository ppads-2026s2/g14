-- Complementa a autorização de avulsos sem reaplicar a migration anterior.
BEGIN;

DO $guard$
DECLARE
  executor oid := (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = current_user);
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_class WHERE oid = 'public.presenca'::regclass AND relrowsecurity
  ) OR (
    SELECT count(*) FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename = 'presenca' AND cmd IN ('SELECT', 'ALL')
  ) <> 1 OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname = 'public' AND tablename = 'presenca'
      AND policyname = 'ppads_presenca_leitura' AND cmd = 'SELECT'
      AND permissive = 'PERMISSIVE' AND roles = ARRAY['authenticated'::name]
  ) THEN
    RAISE EXCEPTION 'PPADS: revise as políticas SELECT/ALL de public.presenca antes de aplicar.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc WHERE
      oid = 'public.registrar_presenca_avulso(uuid,text,text,text,boolean)'::regprocedure
      AND proowner = executor
  ) THEN
    RAISE EXCEPTION 'PPADS: execute como proprietário da RPC de presença avulsa.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE oid = executor AND (rolsuper OR rolbypassrls))
    AND EXISTS (
      SELECT 1 FROM pg_catalog.pg_class WHERE oid IN (
        'public.usuario'::regclass, 'public.atividade'::regclass, 'public.evento_organizador'::regclass
      ) AND relrowsecurity AND (relowner <> executor OR relforcerowsecurity)
    ) THEN
    RAISE EXCEPTION 'PPADS: o proprietário da função precisa ler as tabelas de autorização sem RLS.';
  END IF;
END
$guard$;

CREATE FUNCTION ppads_presenca_interna.pode_acessar_presenca(
  p_atividade uuid, p_ignorar_janela boolean DEFAULT false, p_titular uuid DEFAULT NULL
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = '' SET row_security = off
AS $authz$
  SELECT EXISTS (
    SELECT 1 FROM public.usuario u
    WHERE u.auth_user_id = (SELECT auth.uid())
      AND (u.perfil = 'professor' OR (u.perfil = 'aluno' AND u.id = p_titular) OR (
        u.perfil = 'organizador' AND p_ignorar_janela IS NOT TRUE AND EXISTS (
          SELECT 1 FROM public.atividade a
          JOIN public.evento_organizador eo ON eo.evento_id = a.evento_id
          WHERE a.id = p_atividade AND eo.usuario_id = u.id
        )
      ))
  );
$authz$;

REVOKE ALL ON FUNCTION ppads_presenca_interna.pode_acessar_presenca(uuid,boolean,uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ppads_presenca_interna.pode_acessar_presenca(uuid,boolean,uuid) TO authenticated;

ALTER POLICY ppads_presenca_leitura ON public.presenca TO authenticated
  USING (
    ppads_presenca_interna.pode_acessar_presenca(atividade_id, false, usuario_id)
  );

CREATE OR REPLACE FUNCTION public.registrar_presenca_avulso(
  p_atividade uuid, p_nome text, p_email text DEFAULT NULL,
  p_ra text DEFAULT NULL, p_ignorar_janela boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $rpc$
BEGIN
  IF NOT ppads_presenca_interna.pode_acessar_presenca(p_atividade, p_ignorar_janela) THEN
    RETURN jsonb_build_object('ok', false, 'msg', 'Sem permissão para registrar presença avulsa nesta atividade ou ignorar a janela.');
  END IF;
  RETURN ppads_presenca_interna.registrar_presenca_avulso(
    p_atividade, p_nome, p_email, p_ra, COALESCE(p_ignorar_janela, false)
  );
END
$rpc$;

COMMIT;
