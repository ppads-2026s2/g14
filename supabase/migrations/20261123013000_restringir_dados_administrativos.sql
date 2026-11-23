-- Restringe escrita administrativa e leitura de dados pessoais por papel e evento.
-- Aplicar somente depois das quatro migrations de presença documentadas.
BEGIN;

CREATE SCHEMA IF NOT EXISTS ppads_seguranca_interna;
REVOKE ALL ON SCHEMA ppads_seguranca_interna FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA ppads_seguranca_interna TO authenticated;

CREATE OR REPLACE FUNCTION ppads_seguranca_interna.usuario_atual()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $func$
  SELECT u.id FROM public.usuario u WHERE u.auth_user_id = auth.uid()
$func$;

CREATE OR REPLACE FUNCTION ppads_seguranca_interna.eh_professor()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $func$
  SELECT EXISTS (
    SELECT 1 FROM public.usuario u
    WHERE u.auth_user_id = auth.uid() AND u.perfil::text = 'professor'
  )
$func$;

CREATE OR REPLACE FUNCTION ppads_seguranca_interna.eh_organizador()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $func$
  SELECT EXISTS (
    SELECT 1 FROM public.usuario u
    WHERE u.auth_user_id = auth.uid() AND u.perfil::text = 'organizador'
  )
$func$;

CREATE OR REPLACE FUNCTION ppads_seguranca_interna.pode_administrar_evento(p_evento uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $func$
  SELECT ppads_seguranca_interna.eh_professor()
    OR (
      ppads_seguranca_interna.eh_organizador()
      AND EXISTS (
        SELECT 1
        FROM public.evento_organizador eo
        WHERE eo.evento_id = p_evento
          AND eo.usuario_id = ppads_seguranca_interna.usuario_atual()
      )
    )
$func$;

CREATE OR REPLACE FUNCTION ppads_seguranca_interna.pode_ler_usuario(p_usuario uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $func$
  SELECT p_usuario = ppads_seguranca_interna.usuario_atual()
    OR ppads_seguranca_interna.eh_professor()
    OR (
      ppads_seguranca_interna.eh_organizador()
      AND (
        EXISTS (
          SELECT 1
          FROM public.evento_organizador meus
          JOIN public.evento_organizador alvo ON alvo.evento_id = meus.evento_id
          WHERE meus.usuario_id = ppads_seguranca_interna.usuario_atual()
            AND alvo.usuario_id = p_usuario
        )
        OR EXISTS (
          SELECT 1
          FROM public.evento_organizador meus
          JOIN public.evento e ON e.id = meus.evento_id
          WHERE meus.usuario_id = ppads_seguranca_interna.usuario_atual()
            AND e.responsavel_id = p_usuario
        )
        OR EXISTS (
          SELECT 1
          FROM public.evento_organizador meus
          JOIN public.atividade a ON a.evento_id = meus.evento_id
          JOIN public.inscricao i ON i.atividade_id = a.id
          WHERE meus.usuario_id = ppads_seguranca_interna.usuario_atual()
            AND i.usuario_id = p_usuario
        )
      )
    )
$func$;

CREATE OR REPLACE FUNCTION ppads_seguranca_interna.pode_ler_inscricao(
  p_atividade uuid, p_usuario uuid
) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $func$
  SELECT p_usuario = ppads_seguranca_interna.usuario_atual()
    OR ppads_seguranca_interna.eh_professor()
    OR (ppads_seguranca_interna.eh_organizador() AND EXISTS (
      SELECT 1
      FROM public.atividade a
      JOIN public.evento_organizador eo ON eo.evento_id = a.evento_id
      WHERE a.id = p_atividade
        AND eo.usuario_id = ppads_seguranca_interna.usuario_atual()
    ))
$func$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ppads_seguranca_interna
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ppads_seguranca_interna.usuario_atual() TO authenticated;
GRANT EXECUTE ON FUNCTION ppads_seguranca_interna.eh_professor() TO authenticated;
GRANT EXECUTE ON FUNCTION ppads_seguranca_interna.eh_organizador() TO authenticated;
GRANT EXECUTE ON FUNCTION ppads_seguranca_interna.pode_administrar_evento(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION ppads_seguranca_interna.pode_ler_usuario(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION ppads_seguranca_interna.pode_ler_inscricao(uuid,uuid) TO authenticated;

DO $policies$
DECLARE
  alvo regclass;
  politica record;
BEGIN
  -- Dados pessoais e vínculos recebem políticas integralmente novas.
  FOREACH alvo IN ARRAY ARRAY[
    'public.usuario'::regclass,
    'public.inscricao'::regclass,
    'public.evento_organizador'::regclass
  ] LOOP
    FOR politica IN SELECT polname FROM pg_catalog.pg_policy WHERE polrelid = alvo LOOP
      EXECUTE format('DROP POLICY %I ON %s', politica.polname, alvo);
    END LOOP;
  END LOOP;

  -- Eventos e atividades recebem uma política pública de SELECT explícita.
  -- As políticas anteriores são removidas para eliminar ALL/USING(true) ambíguas.
  FOREACH alvo IN ARRAY ARRAY['public.evento'::regclass, 'public.atividade'::regclass] LOOP
    FOR politica IN SELECT polname FROM pg_catalog.pg_policy WHERE polrelid = alvo LOOP
      EXECUTE format('DROP POLICY %I ON %s', politica.polname, alvo);
    END LOOP;
  END LOOP;
END
$policies$;

REVOKE ALL ON TABLE public.usuario FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.inscricao FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.evento_organizador FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.evento, public.atividade FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.usuario, public.inscricao, public.evento_organizador TO authenticated;
GRANT SELECT ON TABLE public.evento, public.atividade TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.evento, public.atividade TO authenticated;
GRANT INSERT, DELETE ON TABLE public.evento_organizador TO authenticated;

CREATE POLICY ppads_evento_leitura_publica ON public.evento
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY ppads_atividade_leitura_publica ON public.atividade
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY ppads_usuario_leitura_segura ON public.usuario
  FOR SELECT TO authenticated
  USING (ppads_seguranca_interna.pode_ler_usuario(id));

CREATE POLICY ppads_inscricao_leitura_segura ON public.inscricao
  FOR SELECT TO authenticated
  USING (ppads_seguranca_interna.pode_ler_inscricao(atividade_id, usuario_id));

CREATE POLICY ppads_evento_organizador_leitura ON public.evento_organizador
  FOR SELECT TO authenticated
  USING (ppads_seguranca_interna.pode_administrar_evento(evento_id));
CREATE POLICY ppads_evento_organizador_insercao ON public.evento_organizador
  FOR INSERT TO authenticated
  WITH CHECK (
    ppads_seguranca_interna.eh_professor()
    AND EXISTS (
      SELECT 1 FROM public.usuario alvo
      WHERE alvo.id = usuario_id
        AND alvo.perfil::text IN ('organizador', 'professor')
    )
  );
CREATE POLICY ppads_evento_organizador_exclusao ON public.evento_organizador
  FOR DELETE TO authenticated
  USING (ppads_seguranca_interna.eh_professor());

CREATE POLICY ppads_evento_insercao ON public.evento
  FOR INSERT TO authenticated
  WITH CHECK (ppads_seguranca_interna.eh_professor());
CREATE POLICY ppads_evento_atualizacao ON public.evento
  FOR UPDATE TO authenticated
  USING (ppads_seguranca_interna.pode_administrar_evento(id))
  WITH CHECK (ppads_seguranca_interna.pode_administrar_evento(id));
CREATE POLICY ppads_evento_exclusao ON public.evento
  FOR DELETE TO authenticated
  USING (ppads_seguranca_interna.pode_administrar_evento(id));

CREATE POLICY ppads_atividade_insercao ON public.atividade
  FOR INSERT TO authenticated
  WITH CHECK (ppads_seguranca_interna.eh_professor());
CREATE POLICY ppads_atividade_atualizacao ON public.atividade
  FOR UPDATE TO authenticated
  USING (ppads_seguranca_interna.pode_administrar_evento(evento_id))
  WITH CHECK (ppads_seguranca_interna.pode_administrar_evento(evento_id));
CREATE POLICY ppads_atividade_exclusao ON public.atividade
  FOR DELETE TO authenticated
  USING (ppads_seguranca_interna.pode_administrar_evento(evento_id));

CREATE OR REPLACE FUNCTION ppads_seguranca_interna.proteger_evento()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $func$
BEGIN
  IF NOT ppads_seguranca_interna.eh_professor() AND (
    NEW.id IS DISTINCT FROM OLD.id
    OR NEW.responsavel_id IS DISTINCT FROM OLD.responsavel_id
    OR NEW.legacy_id IS DISTINCT FROM OLD.legacy_id
  ) THEN
    RAISE EXCEPTION 'Somente professores podem alterar a identidade ou o responsável do evento.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$func$;

CREATE OR REPLACE FUNCTION ppads_seguranca_interna.proteger_atividade()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $func$
BEGIN
  IF NOT ppads_seguranca_interna.eh_professor() AND (
    NEW.id IS DISTINCT FROM OLD.id
    OR NEW.evento_id IS DISTINCT FROM OLD.evento_id
    OR NEW.legacy_id IS DISTINCT FROM OLD.legacy_id
  ) THEN
    RAISE EXCEPTION 'Somente professores podem mover ou alterar a identidade da atividade.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$func$;

REVOKE ALL ON FUNCTION ppads_seguranca_interna.proteger_evento() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ppads_seguranca_interna.proteger_atividade() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS ppadst_proteger_evento ON public.evento;
CREATE TRIGGER ppadst_proteger_evento
  BEFORE UPDATE ON public.evento
  FOR EACH ROW EXECUTE FUNCTION ppads_seguranca_interna.proteger_evento();
DROP TRIGGER IF EXISTS ppadst_proteger_atividade ON public.atividade;
CREATE TRIGGER ppadst_proteger_atividade
  BEFORE UPDATE ON public.atividade
  FOR EACH ROW EXECUTE FUNCTION ppads_seguranca_interna.proteger_atividade();

COMMIT;
