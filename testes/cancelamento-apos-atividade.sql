-- Executar APENAS em PostgreSQL descartável e banco g14_cancelamento_fixture.
-- Não executar no Supabase principal.
\set ON_ERROR_STOP on
DO $$ BEGIN
  IF current_database() <> 'g14_cancelamento_fixture' THEN
    RAISE EXCEPTION 'Teste proibido fora do banco g14_cancelamento_fixture';
  END IF;
  IF to_regclass('public.usuario') IS NOT NULL
     OR to_regclass('public.atividade') IS NOT NULL
     OR to_regclass('public.presenca') IS NOT NULL THEN
    RAISE EXCEPTION 'Teste exige um banco descartável vazio';
  END IF;
END $$;

CREATE TABLE public.atividade (
  id uuid PRIMARY KEY, data_fim timestamptz, status text, permite_cancelamento boolean
);
CREATE TABLE public.inscricao (
  id uuid PRIMARY KEY, atividade_id uuid, usuario_id uuid, status text,
  posicao integer, cancelada_em timestamptz
);
CREATE TABLE public.presenca (
  id uuid PRIMARY KEY, atividade_id uuid, usuario_id uuid, inscricao_id uuid,
  validada boolean
);

-- Dublês só para a regra nova; a autorização REAL já foi testada no PR #7.
CREATE FUNCTION public._ppads_usuario_logado() RETURNS uuid
LANGUAGE sql AS $$SELECT '00000000-0000-0000-0000-000000000101'::uuid$$;
CREATE FUNCTION public._perfil(uuid) RETURNS text
LANGUAGE sql AS $$SELECT current_setting('ppads.perfil_teste',true)::text$$;
CREATE FUNCTION public._ppads_autorizar_operacao_inscricao(text,uuid,uuid,uuid) RETURNS jsonb
LANGUAGE plpgsql AS $$ BEGIN
  IF $2 IS DISTINCT FROM public._ppads_usuario_logado() THEN
    RETURN jsonb_build_object('ok',false,'rn','PERM','msg','Identidade inválida.');
  END IF;
  RETURN NULL;
END $$;
CREATE FUNCTION public._reordenar_fila(uuid) RETURNS void
LANGUAGE plpgsql AS $$BEGIN RETURN; END$$;
CREATE FUNCTION public._promover_primeiro(uuid) RETURNS public.inscricao
LANGUAGE sql AS $$SELECT NULL::public.inscricao$$;


-- Simula a RPC existente antes da aplicação da migration.
-- A migration deverá substituir esta implementação.
CREATE FUNCTION public.cancelar_inscricao(
  p_inscricao uuid,
  p_origem text DEFAULT 'participante',
  p_ator uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
AS $stub$
  SELECT '{"ok":false,"msg":"RPC de teste ainda não substituída"}'::jsonb
$stub$;

\ir ../supabase/migrations/20261130183000_bloquear_cancelamento_apos_atividade.sql

BEGIN;
SELECT set_config('ppads.perfil_teste','aluno',true);
CREATE FUNCTION pg_temp.verificar(cond boolean, nome text) RETURNS void
LANGUAGE plpgsql AS $$BEGIN
  IF cond IS DISTINCT FROM true THEN RAISE EXCEPTION 'FALHA: %',nome; END IF;
  RAISE NOTICE 'OK: %',nome;
END$$;

-- Atividades: futura aberta, passada, futura já realizada.
INSERT INTO public.atividade(id,data_fim,status,permite_cancelamento) VALUES
('00000000-0000-0000-0000-000000000201', now()+interval '2 days','publicada',true),
('00000000-0000-0000-0000-000000000202', now()-interval '2 days','publicada',true),
('00000000-0000-0000-0000-000000000203', now()+interval '2 days','realizada',true),
('00000000-0000-0000-0000-000000000204', now()+interval '2 days','publicada',true);

INSERT INTO public.inscricao(id,atividade_id,usuario_id,status) VALUES
('00000000-0000-0000-0000-000000000301','00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000101','confirmada'),
('00000000-0000-0000-0000-000000000302','00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-000000000101','confirmada'),
('00000000-0000-0000-0000-000000000303','00000000-0000-0000-0000-000000000203','00000000-0000-0000-0000-000000000101','confirmada'),
('00000000-0000-0000-0000-000000000304','00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000101','confirmada'),
('00000000-0000-0000-0000-000000000305','00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000101','confirmada'),
('00000000-0000-0000-0000-000000000306','00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-000000000101','confirmada'),
('00000000-0000-0000-0000-000000000307','00000000-0000-0000-0000-000000000204','00000000-0000-0000-0000-000000000101','confirmada');

-- Presença validada pelo ID da inscrição.
INSERT INTO public.presenca(id,atividade_id,usuario_id,inscricao_id,validada)
VALUES ('00000000-0000-0000-0000-000000000401',
        '00000000-0000-0000-0000-000000000201',NULL,
        '00000000-0000-0000-0000-000000000304',true);

SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000304', 'participante', '00000000-0000-0000-0000-000000000101')->>'ok'='false',
  'presença validada bloqueia cancelamento');

-- Presença não validada identificada por atividade+usuário: também bloqueia.
INSERT INTO public.presenca(id,atividade_id,usuario_id,inscricao_id,validada)
VALUES ('00000000-0000-0000-0000-000000000402',
        '00000000-0000-0000-0000-000000000201',
        '00000000-0000-0000-0000-000000000101',NULL,false);
SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000305', 'participante', '00000000-0000-0000-0000-000000000101')->>'ok'='false',
  'presença não validada bloqueia cancelamento');

SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000302', 'participante', '00000000-0000-0000-0000-000000000101')->>'msg'='O prazo para cancelar esta inscrição já terminou.',
  'atividade terminada bloqueia aluno');
SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000303', 'participante', '00000000-0000-0000-0000-000000000101')->>'msg'='O prazo para cancelar esta inscrição já terminou.',
  'atividade realizada bloqueia aluno mesmo com fim futuro');
SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000306', 'admin', '00000000-0000-0000-0000-000000000101')->>'ok'='false',
  'aluno não contorna prazo enviando origem admin');

SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000301', 'participante', '00000000-0000-0000-0000-000000000101')->>'ok'='false',
  'presença na mesma atividade impede cancelamento');
SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000307', 'participante', '00000000-0000-0000-0000-000000000101')->>'ok'='true',
  'aluno ainda pode cancelar inscrição futura sem presença');

-- Administrador pode cancelar atividade passada se não houver presença.
SELECT set_config('ppads.perfil_teste','professor',true);
SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000302','admin','00000000-0000-0000-0000-000000000101')->>'ok'='true',
  'cancelamento administrativo sem presença continua permitido');
SELECT pg_temp.verificar(
  public.cancelar_inscricao('00000000-0000-0000-0000-000000000304','admin','00000000-0000-0000-0000-000000000101')->>'ok'='false',
  'nem administrador cancela com presença registrada');

-- O teste não deve deixar registros depois da execução.
ROLLBACK;
