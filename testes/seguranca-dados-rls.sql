-- Execute somente em PostgreSQL descartável e no banco vazio g14_seguranca_dados_fixture.
\set ON_ERROR_STOP on
DO $guard$
BEGIN
  IF current_database() <> 'g14_seguranca_dados_fixture'
     OR to_regclass('public.usuario') IS NOT NULL THEN
    RAISE EXCEPTION 'Use apenas o banco descartável e vazio g14_seguranca_dados_fixture.';
  END IF;
END
$guard$;

CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('fixture.uid', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;

CREATE TABLE public.usuario(
  id uuid PRIMARY KEY, auth_user_id uuid UNIQUE, perfil text,
  nome text, email text, legacy_id text, identificacao_institucional text,
  cargo text, unidade text, cracha text, stricto boolean
);
CREATE TABLE public.evento(
  id uuid PRIMARY KEY, titulo text, descricao text, data_inicio timestamptz,
  data_fim timestamptz, responsavel_id uuid, legacy_id text, sigla text,
  modalidade text, status text, publico text, cor text, voluntariado_habilitado boolean
);
CREATE TABLE public.atividade(
  id uuid PRIMARY KEY, evento_id uuid, local_id uuid, titulo text, descricao text,
  data_inicio timestamptz, data_fim timestamptz, legacy_id text, categoria text,
  modalidade text, link text, vagas integer, carga_horaria integer,
  fila_habilitada boolean, permite_cancelamento boolean, status text,
  liberar_link_min integer, convidados integer, exige_presenca_para_certificado boolean
);
CREATE TABLE public.evento_organizador(evento_id uuid, usuario_id uuid,
  PRIMARY KEY(evento_id, usuario_id));
CREATE TABLE public.inscricao(
  id uuid PRIMARY KEY, legacy_id text, atividade_id uuid, usuario_id uuid,
  status text, posicao integer, codigo_checkin text, criada_em timestamptz,
  cancelada_em timestamptz, promovida_em timestamptz,
  reconfirmacao_pendente boolean, reconfirmada_em timestamptz, remarcada_em timestamptz
);

ALTER TABLE public.usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atividade ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evento_organizador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inscricao ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.usuario, public.evento, public.atividade,
  public.evento_organizador, public.inscricao TO anon, authenticated;
CREATE POLICY permissiva_usuario ON public.usuario TO anon, authenticated
  USING (true) WITH CHECK (true);
CREATE POLICY permissiva_evento ON public.evento TO anon, authenticated
  USING (true) WITH CHECK (true);
CREATE POLICY permissiva_atividade ON public.atividade TO anon, authenticated
  USING (true) WITH CHECK (true);
CREATE POLICY permissiva_vinculo ON public.evento_organizador TO anon, authenticated
  USING (true) WITH CHECK (true);
CREATE POLICY permissiva_inscricao ON public.inscricao TO anon, authenticated
  USING (true) WITH CHECK (true);

INSERT INTO public.usuario(id,auth_user_id,perfil,nome,email) VALUES
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','professor','Professor','professor@teste.invalid'),
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','organizador','Organizador A','orga@teste.invalid'),
 ('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003','organizador','Organizador B','orgb@teste.invalid'),
 ('00000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000004','aluno','Aluno A','alunoa@teste.invalid'),
 ('00000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000005','aluno','Aluno B','alunob@teste.invalid');
INSERT INTO public.evento(id,titulo,responsavel_id,legacy_id) VALUES
 ('20000000-0000-0000-0000-000000000001','Evento A','00000000-0000-0000-0000-000000000001','E1'),
 ('20000000-0000-0000-0000-000000000002','Evento B','00000000-0000-0000-0000-000000000001','E2');
INSERT INTO public.atividade(id,evento_id,titulo,legacy_id) VALUES
 ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','Atividade A','A1'),
 ('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','Atividade B','A2');
INSERT INTO public.evento_organizador VALUES
 ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002'),
 ('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003');
INSERT INTO public.inscricao(id,atividade_id,usuario_id,status,codigo_checkin) VALUES
 ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004','confirmada','QR-SEGREDO-A'),
 ('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000005','confirmada','QR-SEGREDO-B');

\ir ../supabase/migrations/20261123013000_restringir_dados_administrativos.sql

DO $privilegios$
BEGIN
  IF has_table_privilege('anon','public.usuario','SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('anon','public.inscricao','SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('anon','public.evento_organizador','SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('anon','public.evento','INSERT,UPDATE,DELETE')
     OR has_table_privilege('anon','public.atividade','INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'Anon manteve privilégio administrativo ou acesso a dados sensíveis.';
  END IF;
  IF NOT has_table_privilege('anon','public.evento','SELECT')
     OR NOT has_table_privilege('anon','public.atividade','SELECT') THEN
    RAISE EXCEPTION 'A leitura pública de eventos e atividades foi interrompida.';
  END IF;
END
$privilegios$;

SET ROLE anon;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.evento) <> 2 OR (SELECT count(*) FROM public.atividade) <> 2 THEN
    RAISE EXCEPTION 'Anon deve continuar lendo eventos e atividades.';
  END IF;
END $$;
RESET ROLE;

SET ROLE authenticated;
DO $aluno$
BEGIN
  PERFORM set_config('fixture.uid','10000000-0000-0000-0000-000000000004',true);
  IF (SELECT array_agg(id) FROM public.usuario) IS DISTINCT FROM
     ARRAY['00000000-0000-0000-0000-000000000004'::uuid]
     OR (SELECT array_agg(codigo_checkin) FROM public.inscricao) IS DISTINCT FROM ARRAY['QR-SEGREDO-A']::text[] THEN
    RAISE EXCEPTION 'Aluno deve ler somente o próprio usuário e código de check-in.';
  END IF;
  BEGIN
    UPDATE public.usuario SET perfil = 'professor';
    RAISE EXCEPTION 'Aluno conseguiu alterar perfil.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$aluno$;

DO $organizador$
BEGIN
  PERFORM set_config('fixture.uid','10000000-0000-0000-0000-000000000002',true);
  IF (SELECT array_agg(id ORDER BY id) FROM public.usuario) IS DISTINCT FROM ARRAY[
       '00000000-0000-0000-0000-000000000001'::uuid,
       '00000000-0000-0000-0000-000000000002'::uuid,
       '00000000-0000-0000-0000-000000000004'::uuid]
     OR (SELECT array_agg(codigo_checkin) FROM public.inscricao) IS DISTINCT FROM ARRAY['QR-SEGREDO-A']::text[]
     OR (SELECT array_agg(evento_id) FROM public.evento_organizador) IS DISTINCT FROM
        ARRAY['20000000-0000-0000-0000-000000000001'::uuid] THEN
    RAISE EXCEPTION 'Organizador A recebeu dados de outro evento.';
  END IF;
  UPDATE public.evento SET titulo = 'Evento A editado'
    WHERE id = '20000000-0000-0000-0000-000000000001';
  UPDATE public.evento SET titulo = 'Evento B indevido'
    WHERE id = '20000000-0000-0000-0000-000000000002';
  UPDATE public.atividade SET titulo = 'Atividade A editada'
    WHERE id = '30000000-0000-0000-0000-000000000001';
  BEGIN
    INSERT INTO public.evento_organizador VALUES
      ('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002');
    RAISE EXCEPTION 'Organizador conseguiu criar o próprio vínculo.';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.evento SET responsavel_id = '00000000-0000-0000-0000-000000000002'
      WHERE id = '20000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'Organizador conseguiu trocar o responsável do evento.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$organizador$;
RESET ROLE;

DO $resultado_organizador$
BEGIN
  IF (SELECT titulo FROM public.evento WHERE id='20000000-0000-0000-0000-000000000001') <> 'Evento A editado'
     OR (SELECT titulo FROM public.evento WHERE id='20000000-0000-0000-0000-000000000002') <> 'Evento B'
     OR (SELECT titulo FROM public.atividade WHERE id='30000000-0000-0000-0000-000000000001') <> 'Atividade A editada' THEN
    RAISE EXCEPTION 'Escopo de atualização do organizador está incorreto.';
  END IF;
END
$resultado_organizador$;

SET ROLE authenticated;
DO $professor$
BEGIN
  PERFORM set_config('fixture.uid','10000000-0000-0000-0000-000000000001',true);
  IF (SELECT count(*) FROM public.usuario) <> 5 OR (SELECT count(*) FROM public.inscricao) <> 2 THEN
    RAISE EXCEPTION 'Professor perdeu a leitura global prevista.';
  END IF;
  UPDATE public.evento SET titulo = 'Evento B pelo professor'
    WHERE id = '20000000-0000-0000-0000-000000000002';
  INSERT INTO public.evento_organizador VALUES
    ('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001');
END
$professor$;
RESET ROLE;

-- Professor nao pode atribuir poderes administrativos a perfil de aluno.
SET ROLE authenticated;
DO $professor_vinculo$
BEGIN
  PERFORM set_config('fixture.uid','10000000-0000-0000-0000-000000000001',true);
  BEGIN
    INSERT INTO public.evento_organizador(evento_id,usuario_id) VALUES
      ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005');
    RAISE EXCEPTION 'Professor conseguiu cadastrar aluno como organizador.';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL;
  END;
END
$professor_vinculo$;
RESET ROLE;

-- Simula um vinculo legado indevido inserido por um administrador privilegiado.
-- Mesmo com o registro existente, o aluno deve continuar sem poderes.
INSERT INTO public.evento_organizador(evento_id,usuario_id) VALUES
  ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005');

SET ROLE authenticated;
DO $aluno_vinculado$
DECLARE
  v_alteracoes integer;
BEGIN
  PERFORM set_config('fixture.uid','10000000-0000-0000-0000-000000000005',true);
  IF (SELECT count(*) FROM public.usuario) <> 1
    OR (SELECT count(*) FROM public.inscricao) <> 1
    OR (SELECT count(*) FROM public.evento_organizador) <> 0 THEN
    RAISE EXCEPTION 'Aluno com vinculo indevido conseguiu ler dados administrativos.';
  END IF;
  UPDATE public.evento SET titulo = 'Alteracao indevida pelo aluno'
    WHERE id = '20000000-0000-0000-0000-000000000001';
  GET DIAGNOSTICS v_alteracoes = ROW_COUNT;
  IF v_alteracoes <> 0 THEN
    RAISE EXCEPTION 'Aluno com vinculo indevido conseguiu modificar evento.';
  END IF;
  UPDATE public.atividade SET titulo = 'Alteracao indevida pelo aluno'
    WHERE id = '30000000-0000-0000-0000-000000000001';
  GET DIAGNOSTICS v_alteracoes = ROW_COUNT;
  IF v_alteracoes <> 0 THEN
    RAISE EXCEPTION 'Aluno com vinculo indevido conseguiu modificar atividade.';
  END IF;
END
$aluno_vinculado$;

DO $organizador_b$
DECLARE
  v_alteracoes integer;
BEGIN
  PERFORM set_config('fixture.uid','10000000-0000-0000-0000-000000000003',true);
  IF EXISTS (SELECT 1 FROM public.inscricao
             WHERE atividade_id = '30000000-0000-0000-0000-000000000001')
     OR EXISTS (SELECT 1 FROM public.usuario
                WHERE id = '00000000-0000-0000-0000-000000000004')
     OR EXISTS (SELECT 1 FROM public.evento_organizador
                WHERE evento_id = '20000000-0000-0000-0000-000000000001') THEN
    RAISE EXCEPTION 'Organizador B leu dados do evento A.';
  END IF;
  UPDATE public.evento SET titulo = 'Alteracao indevida por B'
    WHERE id = '20000000-0000-0000-0000-000000000001';
  GET DIAGNOSTICS v_alteracoes = ROW_COUNT;
  IF v_alteracoes <> 0 THEN
    RAISE EXCEPTION 'Organizador B alterou evento A.';
  END IF;
END
$organizador_b$;
RESET ROLE;

SELECT 'Segurança de dados administrativos: cenários aprovados' AS resultado;
