-- Execute somente em um cluster PostgreSQL descartável com banco g14_inscricoes_auth_fixture.
\set ON_ERROR_STOP on
DO $$
BEGIN
  IF current_database() <> 'g14_inscricoes_auth_fixture'
     OR to_regclass('public.usuario') IS NOT NULL
     OR to_regnamespace('auth') IS NOT NULL THEN
    RAISE EXCEPTION 'Use o banco descartável e vazio g14_inscricoes_auth_fixture.';
  END IF;
END $$;

CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('fixture.uid', true), '')::uuid
$$;
CREATE TABLE public.usuario(id uuid PRIMARY KEY, auth_user_id uuid UNIQUE, perfil text);
CREATE TABLE public.evento(id uuid PRIMARY KEY);
CREATE TABLE public.evento_organizador(evento_id uuid, usuario_id uuid);
CREATE TABLE public.local(id uuid PRIMARY KEY);
CREATE TABLE public.bloqueio_local(id uuid PRIMARY KEY);
CREATE TABLE public.atividade(
  id uuid PRIMARY KEY, evento_id uuid, titulo text, status text,
  data_inicio timestamptz, data_fim timestamptz, vagas int,
  fila_habilitada boolean, permite_cancelamento boolean
);
CREATE TABLE public.inscricao(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), atividade_id uuid, usuario_id uuid,
  status text, posicao int, codigo_checkin text, cancelada_em timestamptz,
  promovida_em timestamptz, reconfirmacao_pendente boolean DEFAULT false,
  remarcada_em timestamptz, reconfirmada_em timestamptz
);
CREATE FUNCTION public._perfil(p_usuario uuid) RETURNS text LANGUAGE sql AS $$
  SELECT perfil FROM public.usuario WHERE id = p_usuario
$$;
CREATE FUNCTION public._autorizar_inscricao(p_acao text, p_ator uuid, p_dono uuid)
RETURNS jsonb LANGUAGE sql AS $$ SELECT NULL::jsonb $$;
CREATE FUNCTION public._ocupadas(uuid) RETURNS bigint LANGUAGE sql AS $$ SELECT 0::bigint $$;
CREATE FUNCTION public._codigo_checkin() RETURNS text LANGUAGE sql AS $$ SELECT 'FIXTURE'::text $$;
CREATE FUNCTION public._reordenar_fila(uuid) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
CREATE FUNCTION public._promover_primeiro(uuid) RETURNS public.inscricao LANGUAGE sql AS $$
  SELECT NULL::public.inscricao
$$;

-- Stubs reproduzem apenas assinaturas e privilégios, sem regras legadas.
CREATE FUNCTION public.inscrever(p_atividade uuid, p_usuario uuid, p_agora timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.cancelar_inscricao(p_inscricao uuid, p_origem text DEFAULT 'participante', p_ator uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.promover_inscricao(p_inscricao uuid, p_ator uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.marcar_reconfirmacao(p_inscricoes uuid[], p_ator uuid DEFAULT NULL)
RETURNS integer LANGUAGE sql SECURITY DEFINER AS $$ SELECT 0 $$;
CREATE FUNCTION public.reconfirmar_inscricao(p_inscricao uuid, p_ator uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT '{}'::jsonb $$;

\ir ../supabase/migrations/20261122000001_proteger_rpcs_inscricao_auth.sql

BEGIN;
CREATE FUNCTION pg_temp.id(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
CREATE FUNCTION pg_temp.verificar(ok boolean, descricao text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION '%', descricao; END IF;
END $$;

SELECT pg_temp.verificar(to_regprocedure('public.inscrever(uuid,uuid,timestamptz,uuid)') IS NULL,
  'A assinatura de quatro argumentos não pode existir');
SELECT pg_temp.verificar(count(*) = 5 AND bool_and(
    NOT has_function_privilege('anon', oid, 'EXECUTE')
    AND has_function_privilege('authenticated', oid, 'EXECUTE')),
  'As cinco assinaturas devem estar acessíveis somente ao papel de aplicação autenticado')
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace AND proname IN
  ('inscrever','cancelar_inscricao','promover_inscricao','marcar_reconfirmacao','reconfirmar_inscricao');

INSERT INTO public.usuario VALUES
 (pg_temp.id(1),pg_temp.id(101),'aluno'), (pg_temp.id(2),pg_temp.id(102),'aluno'),
 (pg_temp.id(3),pg_temp.id(103),'professor'), (pg_temp.id(4),pg_temp.id(104),'organizador');
INSERT INTO public.evento VALUES (pg_temp.id(21)), (pg_temp.id(22));
INSERT INTO public.evento_organizador VALUES (pg_temp.id(21),pg_temp.id(4));
INSERT INTO public.atividade VALUES
 (pg_temp.id(11),pg_temp.id(21),'Evento A','aberta',now()+interval '1 day',now()+interval '2 days',NULL,true,true),
 (pg_temp.id(12),pg_temp.id(22),'Evento B','aberta',now()+interval '3 days',now()+interval '4 days',NULL,true,true),
 (pg_temp.id(13),pg_temp.id(21),'Expirada','aberta',now()-interval '2 days',now()-interval '1 day',NULL,true,true);
INSERT INTO public.inscricao(id,atividade_id,usuario_id,status) VALUES
 (pg_temp.id(31),pg_temp.id(11),pg_temp.id(2),'espera'),
 (pg_temp.id(32),pg_temp.id(12),pg_temp.id(2),'espera');

SET LOCAL ROLE authenticated;
SELECT pg_temp.verificar(public.inscrever(pg_temp.id(11),pg_temp.id(1))->>'rn' = 'PERM',
  'Uma chamada sem identidade deve ser recusada');
SELECT set_config('fixture.uid',pg_temp.id(101)::text,true);
SELECT pg_temp.verificar(public.inscrever(pg_temp.id(11),pg_temp.id(2))->>'rn' = 'PERM',
  'Aluno só pode se inscrever em nome próprio');
SELECT pg_temp.verificar(public.cancelar_inscricao(pg_temp.id(31), p_ator => pg_temp.id(2))->>'rn' = 'PERM',
  'Uma identidade declarada divergente é recusada');
SELECT pg_temp.verificar(public.promover_inscricao(pg_temp.id(31))->>'rn' = 'PERM',
  'Aluno não pode promover');
SELECT pg_temp.verificar(public.reconfirmar_inscricao(pg_temp.id(31))->>'rn' = 'PERM',
  'Aluno não pode reconfirmar a inscrição de outra pessoa');
SELECT pg_temp.verificar(public.inscrever(pg_temp.id(13),pg_temp.id(1),now()-interval '3 days')->>'rn' = 'F06',
  'Data fornecida pelo cliente não muda o prazo do servidor');
SELECT pg_temp.verificar(public.inscrever(pg_temp.id(11),pg_temp.id(1))->>'ok' = 'true',
  'Aluno pode se inscrever em nome próprio');

SELECT set_config('fixture.uid',pg_temp.id(104)::text,true);
SELECT pg_temp.verificar(public.promover_inscricao(pg_temp.id(32))->>'rn' = 'PERM',
  'Organizador não pode promover em evento sem vínculo');
DO $$
BEGIN
  BEGIN
    PERFORM public.marcar_reconfirmacao(ARRAY[pg_temp.id(31),pg_temp.id(32)]);
    RAISE EXCEPTION 'Lote misto deveria falhar integralmente';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SELECT pg_temp.verificar(NOT EXISTS(SELECT 1 FROM public.inscricao WHERE reconfirmacao_pendente),
  'Um lote indevido não pode produzir atualizações parciais');
SET LOCAL ROLE authenticated;
SELECT pg_temp.verificar(public.promover_inscricao(pg_temp.id(31))->>'ok' = 'true',
  'Organizador pode operar no evento vinculado');
SELECT set_config('fixture.uid',pg_temp.id(103)::text,true);
SELECT pg_temp.verificar(public.marcar_reconfirmacao(ARRAY[pg_temp.id(31),pg_temp.id(32)]) = 2,
  'Professor mantém escopo global nas operações em lote');
ROLLBACK;
