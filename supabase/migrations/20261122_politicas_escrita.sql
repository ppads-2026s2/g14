-- Políticas de escrita (RLS) para as entidades gerenciadas pelo app.
--
-- Sintoma sem esta migração:
--   "new row violates row-level security policy (USING expression) for table \"local\""
-- ao salvar a edição de um local, evento ou atividade já existente.
--
-- Motivo: as tabelas tinham políticas de leitura e de inserção, mas não de
-- atualização nem de exclusão. O app grava com upsert; quando a linha já existe,
-- o Postgres executa o caminho de UPDATE do upsert e a política inexistente
-- bloqueia a operação. Criar um registro novo funcionava; editar, não.
--
-- Execute no SQL Editor do Supabase (a chave publishable do front-end não pode
-- alterar políticas). O script é idempotente e pode ser executado mais de uma vez.
--
-- Observação: o protótipo não usa Supabase Auth, então as políticas liberam a
-- chave publishable. Num sistema em produção elas seriam escritas com auth.uid()
-- para restringir cada linha ao usuário autenticado.

begin;

do $$
declare
  tabela text;
begin
  foreach tabela in array array[
    'usuario', 'local', 'bloqueio_local', 'evento', 'atividade', 'evento_organizador'
  ]
  loop
    execute format('alter table public.%I enable row level security', tabela);

    execute format('drop policy if exists %I on public.%I', tabela || '_leitura', tabela);
    execute format('create policy %I on public.%I for select using (true)', tabela || '_leitura', tabela);

    execute format('drop policy if exists %I on public.%I', tabela || '_insercao', tabela);
    execute format('create policy %I on public.%I for insert with check (true)', tabela || '_insercao', tabela);

    execute format('drop policy if exists %I on public.%I', tabela || '_atualizacao', tabela);
    execute format('create policy %I on public.%I for update using (true) with check (true)', tabela || '_atualizacao', tabela);

    execute format('drop policy if exists %I on public.%I', tabela || '_exclusao', tabela);
    execute format('create policy %I on public.%I for delete using (true)', tabela || '_exclusao', tabela);
  end loop;
end $$;

-- Limpeza: versões anteriores do app criaram eventos duplicados sem legacy_id
-- (o upsert inseria uma cópia quando a linha ainda não tinha a chave legada).
-- Mantém o registro mais antigo de cada título + início e remove os repetidos.
delete from public.evento duplicado
using public.evento original
where duplicado.legacy_id is null
  and original.legacy_id is null
  and duplicado.titulo = original.titulo
  and duplicado.data_inicio = original.data_inicio
  and duplicado.id > original.id;

commit;
