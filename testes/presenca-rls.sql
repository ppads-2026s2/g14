-- Execute com psql em PostgreSQL descartável e banco vazio g14_presenca_rls_fixture.
\set ON_ERROR_STOP on
DO $guard$
BEGIN
  IF current_database() <> 'g14_presenca_rls_fixture' OR to_regclass('public.presenca') IS NOT NULL THEN
    RAISE EXCEPTION 'Use apenas o banco descartável e vazio g14_presenca_rls_fixture.';
  END IF;
END
$guard$;

CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('fixture.uid', true), '')::uuid
$$;
CREATE TABLE public.usuario(id uuid PRIMARY KEY, auth_user_id uuid UNIQUE, perfil text);
CREATE TABLE public.atividade(id uuid PRIMARY KEY, evento_id uuid);
CREATE TABLE public.evento_organizador(evento_id uuid, usuario_id uuid);
CREATE TABLE public.presenca(id int PRIMARY KEY, atividade_id uuid, usuario_id uuid);
ALTER TABLE public.usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atividade ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evento_organizador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenca ENABLE ROW LEVEL SECURITY;
-- Sem políticas de leitura nas tabelas relacionadas para os papéis da aplicação.
GRANT SELECT ON public.presenca TO anon, authenticated;
CREATE FUNCTION public._ppads_usuario_atual() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT id FROM public.usuario WHERE auth_user_id = auth.uid()
$$;
CREATE FUNCTION public._ppads_pode_validar_presenca() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.usuario WHERE auth_user_id = auth.uid() AND perfil IN ('professor','organizador'))
$$;
CREATE POLICY ppads_presenca_leitura ON public.presenca FOR SELECT TO authenticated
  USING (usuario_id = (SELECT public._ppads_usuario_atual()) OR (SELECT public._ppads_pode_validar_presenca()));
CREATE FUNCTION public.registrar_presenca_avulso(p_atividade uuid,p_nome text,p_email text DEFAULT NULL,
  p_ra text DEFAULT NULL,p_ignorar_janela boolean DEFAULT false) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER AS $$ SELECT jsonb_build_object('ok', true) $$;

INSERT INTO public.usuario VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','organizador'),
 ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','organizador'),
 ('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000003','professor'),
 ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000004','aluno'),
 ('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000005','aluno');
INSERT INTO public.atividade VALUES
 ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000021'),
 ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000022');
INSERT INTO public.evento_organizador VALUES
 ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000022','00000000-0000-0000-0000-000000000002');
INSERT INTO public.presenca VALUES
 (1,'00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000004'),
 (2,'00000000-0000-0000-0000-000000000011',NULL),
 (3,'00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000005'),
 (4,'00000000-0000-0000-0000-000000000012',NULL),
 (5,'00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000001');

\ir ../supabase/migrations/20261122201000_autorizar_presenca_avulsa.sql
\ir ../supabase/migrations/20261123001500_restringir_leitura_presenca_por_evento.sql

SET ROLE authenticated;
DO $test$
DECLARE
  atividade_a uuid := '00000000-0000-0000-0000-000000000011';
  atividade_b uuid := '00000000-0000-0000-0000-000000000012';
BEGIN
  PERFORM set_config('fixture.uid','00000000-0000-0000-0000-000000000001',true);
  IF (SELECT array_agg(id ORDER BY id) FROM public.presenca) IS DISTINCT FROM ARRAY[1,2] THEN
    RAISE EXCEPTION 'Organizador A deve ver apenas inscrições e avulsos do evento A.';
  END IF;
  IF (public.registrar_presenca_avulso(atividade_a,'Teste')->>'ok') IS DISTINCT FROM 'true'
    OR (public.registrar_presenca_avulso(atividade_b,'Teste')->>'ok') IS DISTINCT FROM 'false'
    OR (public.registrar_presenca_avulso(atividade_a,'Teste',p_ignorar_janela=>true)->>'ok') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'RPC e política precisam respeitar o mesmo vínculo e a exceção de horário.';
  END IF;
  PERFORM set_config('fixture.uid','00000000-0000-0000-0000-000000000002',true);
  IF (SELECT array_agg(id ORDER BY id) FROM public.presenca) IS DISTINCT FROM ARRAY[3,4,5] THEN
    RAISE EXCEPTION 'Organizador B deve ver apenas inscrições e avulsos do evento B.';
  END IF;
  PERFORM set_config('fixture.uid','00000000-0000-0000-0000-000000000003',true);
  IF (SELECT array_agg(id ORDER BY id) FROM public.presenca) IS DISTINCT FROM ARRAY[1,2,3,4,5]
    OR (public.registrar_presenca_avulso(atividade_b,'Teste',p_ignorar_janela=>true)->>'ok') IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Professor deve manter acesso global e exceção de horário.';
  END IF;
  PERFORM set_config('fixture.uid','00000000-0000-0000-0000-000000000004',true);
  IF (SELECT array_agg(id ORDER BY id) FROM public.presenca) IS DISTINCT FROM ARRAY[1]
    OR (public.registrar_presenca_avulso(atividade_a,'Teste')->>'ok') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'Aluno deve ver só a própria presença e não registrar avulsos.';
  END IF;
END
$test$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.presenca) THEN RAISE EXCEPTION 'Anon não pode consultar presenças.'; END IF;
END $$;
RESET ROLE;
SELECT 'RLS e autorização avulsa: cenários aprovados' AS resultado;

-- Exercita as entradas públicas da terceira migration. Os corpos anteriores são dublês.
ALTER TABLE public.presenca ALTER COLUMN id TYPE uuid
USING ('00000000-0000-0000-0000-' || lpad(id::text, 12, '0'))::uuid;
ALTER TABLE public.usuario ADD COLUMN cracha text, ADD COLUMN identificacao_institucional text;
UPDATE public.usuario SET cracha = '04:AA:BB:CC', identificacao_institucional = 'RA-ALUNO'
WHERE perfil = 'aluno' AND id = '00000000-0000-0000-0000-000000000004';
CREATE TABLE public.inscricao(atividade_id uuid, usuario_id uuid, codigo_checkin text);
INSERT INTO public.inscricao VALUES
 ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000004','QR-ALUNO'),
 ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000005','QR-OUTRO');
CREATE FUNCTION public.registrar_presenca_inscrito(p_atividade uuid, p_identificador text,
  p_metodo text, p_ignorar_janela boolean DEFAULT false) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER AS $$ SELECT jsonb_build_object('ok', true, 'excecao', p_ignorar_janela) $$;
CREATE FUNCTION public.validar_presenca_remota(p_presenca uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER AS $$ SELECT jsonb_build_object('ok', true) $$;
CREATE FUNCTION public.validar_todas_presencas_remotas(p_atividade uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER AS $$ SELECT jsonb_build_object('ok', true) $$;
CREATE FUNCTION public.remover_presenca_remota(p_presenca uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER AS $$ SELECT jsonb_build_object('ok', true) $$;

\ir ../supabase/migrations/20261123004500_autorizar_rpcs_presenca_por_evento.sql

SET ROLE authenticated;
DO $test$
DECLARE
  atividade_a uuid := '00000000-0000-0000-0000-000000000011';
  atividade_b uuid := '00000000-0000-0000-0000-000000000012';
  presenca_a uuid := '00000000-0000-0000-0000-000000000001';
  presenca_b uuid := '00000000-0000-0000-0000-000000000003';
  perfil_ator text;
  alvo uuid;
  registro uuid;
  esperado text;
BEGIN
  FOR perfil_ator, alvo, registro, esperado IN VALUES
    ('1', atividade_a, presenca_a, 'true'), ('1', atividade_b, presenca_b, 'false'),
    ('2', atividade_a, presenca_a, 'false'), ('2', atividade_b, presenca_b, 'true'),
    ('3', atividade_a, presenca_a, 'true'), ('3', atividade_b, presenca_b, 'true'),
    ('4', atividade_a, presenca_a, 'false')
  LOOP
    PERFORM set_config('fixture.uid','00000000-0000-0000-0000-' || lpad(perfil_ator,12,'0'),true);
    IF (public.registrar_presenca_inscrito(alvo, 'QR-OUTRO', 'qr')->>'ok') IS DISTINCT FROM esperado
      OR (public.validar_presenca_remota(registro)->>'ok') IS DISTINCT FROM esperado
      OR (public.validar_todas_presencas_remotas(alvo)->>'ok') IS DISTINCT FROM esperado
      OR (public.remover_presenca_remota(registro)->>'ok') IS DISTINCT FROM esperado THEN
      RAISE EXCEPTION 'Escopo incorreto para ator % e atividade %', perfil_ator, alvo;
    END IF;
  END LOOP;
  IF (public.registrar_presenca_inscrito(atividade_a,'QR-ALUNO','qr')->>'ok') IS DISTINCT FROM 'true'
    OR (public.registrar_presenca_inscrito(atividade_a,'04:aa:bb:cc','nfc')->>'ok') IS DISTINCT FROM 'true'
    OR (public.registrar_presenca_inscrito(atividade_a,'RA-ALUNO','manual')->>'ok') IS DISTINCT FROM 'true'
    OR (public.registrar_presenca_inscrito(atividade_a,'QR-ALUNO','qr',true)->>'ok') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'Check-in próprio ou regra de janela incorretos.';
  END IF;
  PERFORM set_config('fixture.uid','00000000-0000-0000-0000-000000000001',true);
  IF (public.registrar_presenca_inscrito(atividade_a,'QR-ALUNO','qr',true)->>'ok') IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'Organizador não pode ignorar a janela.';
  END IF;
  PERFORM set_config('fixture.uid','00000000-0000-0000-0000-000000000003',true);
  IF (public.registrar_presenca_inscrito(atividade_b,'QR-TESTE','qr',true)->>'excecao') IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Professor deve conseguir encaminhar a exceção.';
  END IF;
END
$test$;
RESET ROLE;
DO $$ BEGIN
  IF has_function_privilege('anon','public.registrar_presenca_inscrito(uuid,text,text,boolean)','execute')
    OR has_function_privilege('authenticated','ppads_presenca_interna.validar_presenca_remota(uuid)','execute') THEN
    RAISE EXCEPTION 'Permissão de execução indevida.';
  END IF;
END $$;
SELECT 'Quatro RPCs: cenários de autorização aprovados' AS resultado;
