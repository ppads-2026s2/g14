-- Teste isolado da automacao versionada do cadastro Supabase Auth.
-- RODAR SOMENTE em PostgreSQL descartavel e banco g14_cadastro_auth_fixture.
\set ON_ERROR_STOP on
DO $guard$
BEGIN
  IF current_database() <> 'g14_cadastro_auth_fixture'
     OR to_regclass('public.usuario') IS NOT NULL
     OR to_regclass('auth.users') IS NOT NULL THEN
    RAISE EXCEPTION 'Execute apenas no banco descartavel e vazio g14_cadastro_auth_fixture.';
  END IF;
END
$guard$;

CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  email text UNIQUE,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE public.usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  email text NOT NULL UNIQUE,
  identificacao_institucional text UNIQUE,
  perfil text CHECK (perfil IN ('aluno','organizador','professor')),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL
);
ALTER TABLE public.usuario ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.usuario FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT INSERT ON auth.users TO authenticated;

INSERT INTO public.usuario(nome,email,perfil)
  VALUES ('Perfil legado', 'legado@teste.invalid', 'organizador');

\ir ../supabase/migrations/20261123020000_versionar_cadastro_aluno_auth.sql

-- O cadastro deve funcionar sem INSERT direto em public.usuario.
SET ROLE authenticated;
INSERT INTO auth.users(id,email,raw_user_meta_data)
VALUES ('90000000-0000-0000-0000-000000000001', 'novo@teste.invalid',
        '{"nome":"Aluno Novo","ra":"ra0001","perfil":"professor"}'::jsonb);
RESET ROLE;

DO $resultado$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.usuario
    WHERE email = 'novo@teste.invalid'
      AND nome = 'Aluno Novo'
      AND identificacao_institucional = 'RA0001'
      AND perfil = 'aluno'
      AND auth_user_id = '90000000-0000-0000-0000-000000000001'::uuid
  ) THEN
    RAISE EXCEPTION 'Cadastro novo ou bloqueio de elevacao de perfil falhou.';
  END IF;
END
$resultado$;

-- O perfil antigo nao pode ser tomado por cadastro novo com mesmo e-mail.
SET ROLE authenticated;
DO $duplicado$
BEGIN
  BEGIN
    INSERT INTO auth.users(id,email,raw_user_meta_data)
    VALUES ('90000000-0000-0000-0000-000000000002', 'LEGADO@TESTE.INVALID', '{}'::jsonb);
    RAISE EXCEPTION 'Cadastro assumiu indevidamente perfil legado.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Já existe um perfil PPADS com este e-mail.' THEN
      RAISE;
    END IF;
  END;
END
$duplicado$;
RESET ROLE;

DO $final$
BEGIN
  IF (SELECT count(*) FROM auth.users) <> 1
     OR (SELECT count(*) FROM public.usuario) <> 2
     OR EXISTS (SELECT 1 FROM public.usuario
                WHERE email = 'legado@teste.invalid' AND auth_user_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Cadastro duplicado nao foi revertido ou perfil legado foi alterado.';
  END IF;
END
$final$;
SELECT 'Cadastro Auth: teste descartavel aprovado' AS resultado;
