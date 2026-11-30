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

-- Estado observado no Supabase, mais as políticas de atualização e exclusão legadas.
CREATE SCHEMA ppads_seguranca_interna;
GRANT USAGE ON SCHEMA auth, ppads_seguranca_interna TO authenticated;
GRANT SELECT ON public.usuario TO authenticated;
CREATE FUNCTION ppads_seguranca_interna.eh_professor() RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM public.usuario WHERE auth_user_id = auth.uid() AND perfil = 'professor')
$$;
ALTER TABLE public.evento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atividade ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evento_organizador ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.local ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bloqueio_local ENABLE ROW LEVEL SECURITY;
CREATE POLICY ppads_evento_insercao ON public.evento
  FOR INSERT TO authenticated WITH CHECK (ppads_seguranca_interna.eh_professor());
CREATE POLICY ppads_atividade_insercao ON public.atividade
  FOR INSERT TO authenticated WITH CHECK (ppads_seguranca_interna.eh_professor());
CREATE POLICY ppads_evento_organizador_insercao ON public.evento_organizador
  FOR INSERT TO authenticated WITH CHECK (ppads_seguranca_interna.eh_professor()
    AND EXISTS (SELECT 1 FROM public.usuario WHERE id = usuario_id AND perfil = 'organizador'));
CREATE POLICY "Permitir insert em atividade" ON public.local FOR INSERT WITH CHECK (true);
CREATE POLICY local_insercao ON public.local FOR INSERT WITH CHECK (true);
CREATE POLICY "Permitir insert em atividade" ON public.bloqueio_local FOR INSERT WITH CHECK (true);
CREATE POLICY bloqueio_local_insercao ON public.bloqueio_local FOR INSERT WITH CHECK (true);
CREATE POLICY local_atualizacao ON public.local FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY local_exclusao ON public.local FOR DELETE USING (true);
CREATE POLICY bloqueio_local_atualizacao ON public.bloqueio_local FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY bloqueio_local_exclusao ON public.bloqueio_local FOR DELETE USING (true);
CREATE POLICY local_leitura ON public.local FOR SELECT USING (true);
CREATE POLICY bloqueio_local_leitura ON public.bloqueio_local FOR SELECT USING (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.local, public.bloqueio_local TO PUBLIC;
CREATE TEMP TABLE politicas_preservadas AS
SELECT * FROM pg_policies WHERE schemaname = 'public'
  AND policyname IN ('ppads_evento_insercao', 'ppads_atividade_insercao', 'ppads_evento_organizador_insercao');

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

SELECT pg_temp.verificar(count(*) = 3 AND NOT EXISTS (
    SELECT * FROM politicas_preservadas EXCEPT SELECT * FROM pg_policies
  ), 'As três políticas existentes precisam ser preservadas com os predicados originais')
FROM politicas_preservadas;
SELECT pg_temp.verificar(NOT EXISTS (
  SELECT 1 FROM pg_policies WHERE schemaname = 'public'
    AND tablename IN ('local', 'bloqueio_local') AND cmd <> 'SELECT'
    AND roles <> array['authenticated']::name[]
), 'Escrita não pode ficar aberta para PUBLIC');
SELECT pg_temp.verificar(bool_and(
  NOT has_table_privilege('anon', tabela, 'INSERT')
  AND NOT has_table_privilege('anon', tabela, 'UPDATE')
  AND NOT has_table_privilege('anon', tabela, 'DELETE')
), 'Anon não pode escrever em local nem em bloqueio')
FROM unnest(ARRAY['public.local', 'public.bloqueio_local']) AS tabela;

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

INSERT INTO public.local VALUES (pg_temp.id(41));
INSERT INTO public.bloqueio_local VALUES (pg_temp.id(41));

CREATE FUNCTION pg_temp.verificar_locais(pode_escrever boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  tabela text;
  linhas bigint;
BEGIN
  FOREACH tabela IN ARRAY ARRAY['local', 'bloqueio_local'] LOOP
    BEGIN
      EXECUTE format('insert into public.%I values ($1)', tabela) USING pg_temp.id(42);
      PERFORM pg_temp.verificar(pode_escrever, tabela || ': INSERT deveria ser recusado');
    EXCEPTION WHEN insufficient_privilege THEN
      PERFORM pg_temp.verificar(NOT pode_escrever, tabela || ': INSERT deveria ser permitido');
    END;
    EXECUTE format('update public.%I set id = id where id = $1', tabela) USING pg_temp.id(41);
    GET DIAGNOSTICS linhas = ROW_COUNT;
    PERFORM pg_temp.verificar(linhas = pode_escrever::int, tabela || ': autorização de UPDATE');
    EXECUTE format('delete from public.%I where id = $1', tabela) USING pg_temp.id(41);
    GET DIAGNOSTICS linhas = ROW_COUNT;
    PERFORM pg_temp.verificar(linhas = pode_escrever::int, tabela || ': autorização de DELETE');
  END LOOP;
END $$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.verificar(public.inscrever(pg_temp.id(11),pg_temp.id(1))->>'rn' = 'PERM',
  'Uma chamada sem identidade deve ser recusada');
SELECT set_config('fixture.uid',pg_temp.id(101)::text,true);
SELECT pg_temp.verificar_locais(false);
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
SELECT pg_temp.verificar_locais(false);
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
SELECT pg_temp.verificar_locais(true);
INSERT INTO public.evento_organizador VALUES (pg_temp.id(22),pg_temp.id(4));
DO $$
BEGIN
  BEGIN
    INSERT INTO public.evento_organizador VALUES (pg_temp.id(22),pg_temp.id(1));
    RAISE EXCEPTION 'A política preservada deve recusar vínculo com aluno';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT pg_temp.verificar(public.marcar_reconfirmacao(ARRAY[pg_temp.id(31),pg_temp.id(32)]) = 2,
  'Professor mantém escopo global nas operações em lote');
ROLLBACK;
