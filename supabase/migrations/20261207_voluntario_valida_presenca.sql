-- Voluntário que valida presença: a equipe liga e desliga, por evento.
--
-- Uma linha em public.voluntario_presenca = aquele aluno, voluntário do evento,
-- pode registrar e validar presenças nas atividades do evento. Apagar a linha
-- retira a liberação na hora.
--
-- Aplicar depois de 20261123001500 (pode_acessar_presenca), 20261123004500
-- (RPCs de presença) e 20261123013000 (ppads_seguranca_interna).
-- O voluntário nunca registra fora da janela: isso continua só com o professor.
BEGIN;

DO $guard$
BEGIN
  IF to_regprocedure('ppads_presenca_interna.pode_acessar_presenca(uuid,boolean,uuid)') IS NULL
     OR to_regprocedure('ppads_seguranca_interna.pode_administrar_evento(uuid)') IS NULL
     OR to_regprocedure('ppads_seguranca_interna.usuario_atual()') IS NULL THEN
    RAISE EXCEPTION 'PPADS: aplique antes as migrations de presença e de dados administrativos.';
  END IF;
END
$guard$;

CREATE TABLE IF NOT EXISTS public.voluntario_presenca (
  evento_id   uuid NOT NULL REFERENCES public.evento(id)  ON DELETE CASCADE,
  usuario_id  uuid NOT NULL REFERENCES public.usuario(id) ON DELETE CASCADE,
  ativado_por uuid REFERENCES public.usuario(id) ON DELETE SET NULL,
  ativado_em  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (evento_id, usuario_id)
);
CREATE INDEX IF NOT EXISTS voluntario_presenca_usuario_idx
  ON public.voluntario_presenca (usuario_id);

ALTER TABLE public.voluntario_presenca ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.voluntario_presenca FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.voluntario_presenca TO authenticated;

-- Só aluno recebe a liberação: professor e organizador já validam pelo perfil.
CREATE OR REPLACE FUNCTION ppads_seguranca_interna.eh_aluno(p_usuario uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $func$
  SELECT EXISTS (
    SELECT 1 FROM public.usuario u
    WHERE u.id = p_usuario AND u.perfil::text = 'aluno'
  )
$func$;

-- O usuário da sessão é voluntário liberado no evento desta atividade?
CREATE OR REPLACE FUNCTION ppads_seguranca_interna.valida_presenca_na_atividade(p_atividade uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $func$
  SELECT EXISTS (
    SELECT 1
    FROM public.atividade a
    JOIN public.voluntario_presenca vp ON vp.evento_id = a.evento_id
    WHERE a.id = p_atividade
      AND vp.usuario_id = ppads_seguranca_interna.usuario_atual()
  )
$func$;

REVOKE ALL ON FUNCTION ppads_seguranca_interna.eh_aluno(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ppads_seguranca_interna.valida_presenca_na_atividade(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ppads_seguranca_interna.eh_aluno(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION ppads_seguranca_interna.valida_presenca_na_atividade(uuid) TO authenticated;

DROP POLICY IF EXISTS ppads_voluntario_presenca_leitura  ON public.voluntario_presenca;
DROP POLICY IF EXISTS ppads_voluntario_presenca_insercao ON public.voluntario_presenca;
DROP POLICY IF EXISTS ppads_voluntario_presenca_exclusao ON public.voluntario_presenca;

-- O voluntário lê a própria liberação; a equipe do evento lê todas.
CREATE POLICY ppads_voluntario_presenca_leitura ON public.voluntario_presenca
  FOR SELECT TO authenticated
  USING (
    usuario_id = ppads_seguranca_interna.usuario_atual()
    OR ppads_seguranca_interna.pode_administrar_evento(evento_id)
  );
-- Liga: professor, ou organizador do evento, e sempre em nome de quem está logado.
CREATE POLICY ppads_voluntario_presenca_insercao ON public.voluntario_presenca
  FOR INSERT TO authenticated
  WITH CHECK (
    ppads_seguranca_interna.pode_administrar_evento(evento_id)
    AND ativado_por = ppads_seguranca_interna.usuario_atual()
    AND ppads_seguranca_interna.eh_aluno(usuario_id)
  );
-- Desliga: a mesma equipe.
CREATE POLICY ppads_voluntario_presenca_exclusao ON public.voluntario_presenca
  FOR DELETE TO authenticated
  USING (ppads_seguranca_interna.pode_administrar_evento(evento_id));

-- Presença: mesma regra de antes, mais o voluntário liberado (dentro da janela).
CREATE OR REPLACE FUNCTION ppads_presenca_interna.pode_acessar_presenca(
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
      ) OR (
        u.perfil = 'aluno' AND p_ignorar_janela IS NOT TRUE AND EXISTS (
          SELECT 1 FROM public.atividade a
          JOIN public.voluntario_presenca vp ON vp.evento_id = a.evento_id
          WHERE a.id = p_atividade AND vp.usuario_id = u.id
        )
      ))
  );
$authz$;

-- Para a tela de presenças funcionar, o voluntário lê os inscritos (e seus nomes)
-- das atividades do evento em que foi liberado — nada além disso.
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
    OR EXISTS (
      SELECT 1
      FROM public.voluntario_presenca vp
      JOIN public.atividade a ON a.evento_id = vp.evento_id
      JOIN public.inscricao i ON i.atividade_id = a.id
      WHERE vp.usuario_id = ppads_seguranca_interna.usuario_atual()
        AND i.usuario_id = p_usuario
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
    OR ppads_seguranca_interna.valida_presenca_na_atividade(p_atividade)
$func$;

NOTIFY pgrst, 'reload schema';

COMMIT;
