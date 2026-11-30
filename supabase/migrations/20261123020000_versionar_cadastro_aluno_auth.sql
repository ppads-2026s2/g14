-- Versiona o trigger de cadastro Auth instalado no Supabase G14.
-- Fonte: definicao real exportada do projeto principal em 2026-11-22.
-- Nao vincula automaticamente perfis legados por e-mail.
-- Aplicar somente em ambiente autorizado, depois da seguranca administrativa.
BEGIN;

DO $preflight$
DECLARE
  v_funcao oid;
  v_trigger record;
BEGIN
  IF to_regclass('auth.users') IS NULL OR to_regclass('public.usuario') IS NULL THEN
    RAISE EXCEPTION 'Tabelas auth.users e public.usuario sao obrigatorias.';
  END IF;

  SELECT p.oid INTO v_funcao
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'ppads_criar_perfil_aluno'
    AND p.pronargs = 0;

  IF v_funcao IS NOT NULL AND EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    WHERE p.oid = v_funcao
      AND (NOT p.prosecdef OR pg_get_userbyid(p.proowner) <> 'postgres')
  ) THEN
    RAISE EXCEPTION 'Funcao de cadastro existente tem proprietario ou SECURITY DEFINER inesperado.';
  END IF;

  SELECT t.tgfoid AS funcao, t.tgenabled AS habilitado, t.tgtype AS tipo
    INTO v_trigger
  FROM pg_catalog.pg_trigger t
  WHERE t.tgrelid = 'auth.users'::regclass
    AND t.tgname = 'ppads_novo_aluno'
    AND NOT t.tgisinternal;

  IF FOUND AND (
    v_funcao IS NULL OR v_trigger.funcao <> v_funcao
    OR v_trigger.habilitado NOT IN ('O', 'A')
    OR (v_trigger.tipo & 1) <> 1  -- FOR EACH ROW
    OR (v_trigger.tipo & 4) <> 4  -- INSERT
    OR (v_trigger.tipo & 2) <> 0  -- nao BEFORE
    OR (v_trigger.tipo & 8) <> 0  -- nao DELETE
    OR (v_trigger.tipo & 16) <> 0 -- nao UPDATE
  ) THEN
    RAISE EXCEPTION 'Trigger ppads_novo_aluno existente difere da automacao esperada.';
  END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.ppads_criar_perfil_aluno()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_nome TEXT;
  v_ra TEXT;
BEGIN
  IF NEW.email IS NULL THEN
    RETURN NEW;
  END IF;

  v_nome := LEFT(
    COALESCE(
      NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'nome'), ''),
      SPLIT_PART(NEW.email, '@', 1)
    ),
    150
  );

  v_ra := NULLIF(
    UPPER(BTRIM(NEW.raw_user_meta_data ->> 'ra')),
    ''
  );

  -- Nao vincula automaticamente contas a perfis existentes.
  IF EXISTS (
    SELECT 1 FROM public.usuario
    WHERE LOWER(email) = LOWER(NEW.email)
  ) THEN
    RAISE EXCEPTION 'Já existe um perfil PPADS com este e-mail.';
  END IF;

  INSERT INTO public.usuario (
    nome, email, identificacao_institucional, perfil, auth_user_id
  ) VALUES (
    v_nome, LOWER(NEW.email), v_ra, 'aluno', NEW.id
  );

  RETURN NEW;
END;
$function$;

DO $trigger$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger t
    WHERE t.tgrelid = 'auth.users'::regclass
      AND t.tgname = 'ppads_novo_aluno'
      AND NOT t.tgisinternal
  ) THEN
    CREATE TRIGGER ppads_novo_aluno
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.ppads_criar_perfil_aluno();
  END IF;
END
$trigger$;

-- Nao alterar grants existentes da funcao de cadastro durante o versionamento.
COMMIT;
