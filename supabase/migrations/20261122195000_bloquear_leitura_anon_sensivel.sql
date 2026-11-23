-- Bloqueia SELECT anônimo nas duas tabelas sensíveis, inclusive grants por coluna.
-- Executar a auditoria e salvar o SQL gerado para reversão antes de aplicar.
BEGIN;
SET LOCAL search_path = pg_catalog, pg_temp;

DO $ppads$
DECLARE
  alvo regclass;
  coluna record;
  select_tabela_autenticado boolean;
  colunas_autenticado smallint[];
  colunas_apos smallint[];
BEGIN
  FOREACH alvo IN ARRAY ARRAY['public.usuario'::regclass, 'public.inscricao'::regclass] LOOP
    select_tabela_autenticado := has_table_privilege('authenticated', alvo, 'SELECT');
    SELECT ARRAY(SELECT attnum FROM pg_attribute WHERE attrelid = alvo AND attnum > 0
                 AND NOT attisdropped AND has_column_privilege('authenticated', alvo, attnum, 'SELECT')
                 ORDER BY attnum) INTO colunas_autenticado;

    EXECUTE format('REVOKE SELECT ON TABLE %s FROM PUBLIC, anon', alvo);
    FOR coluna IN SELECT attname FROM pg_attribute
                  WHERE attrelid = alvo AND attnum > 0 AND NOT attisdropped LOOP
      EXECUTE format('REVOKE SELECT (%I) ON TABLE %s FROM PUBLIC, anon', coluna.attname, alvo);
    END LOOP;

    IF has_any_column_privilege('anon', alvo, 'SELECT') THEN
      RAISE EXCEPTION 'PPADS: anon ainda possui SELECT em %; revisar papéis herdados e grantors.', alvo;
    END IF;
    SELECT ARRAY(SELECT attnum FROM pg_attribute WHERE attrelid = alvo AND attnum > 0
                 AND NOT attisdropped AND has_column_privilege('authenticated', alvo, attnum, 'SELECT')
                 ORDER BY attnum) INTO colunas_apos;
    IF has_table_privilege('authenticated', alvo, 'SELECT') IS DISTINCT FROM select_tabela_autenticado
       OR colunas_apos IS DISTINCT FROM colunas_autenticado THEN
      RAISE EXCEPTION 'PPADS: SELECT de authenticated mudaria em %; revisar seus grants explícitos.', alvo;
    END IF;
  END LOOP;
END
$ppads$;

COMMIT;
