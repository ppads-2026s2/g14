-- Restringe as escritas do papel anon sem substituir as políticas autenticadas.
begin;

lock table public.local, public.bloqueio_local in access exclusive mode;

do $guard$
begin
  if pg_catalog.pg_has_role('authenticated', 'anon', 'MEMBER') or exists (
    select 1
    from pg_catalog.pg_class c
    where c.oid in ('public.local'::regclass, 'public.bloqueio_local'::regclass)
      and (not c.relrowsecurity or pg_catalog.pg_has_role('anon', c.relowner, 'USAGE'))
  ) or exists (
    select 1 from pg_catalog.pg_roles
    where rolname = 'anon' and (rolsuper or rolbypassrls)
  ) then
    raise exception 'PPADS: confirme RLS e privilégios do papel anon nas tabelas de locais.';
  end if;
end;
$guard$;

revoke insert, update, delete on table public.local, public.bloqueio_local from anon;

-- Políticas restritivas também bloqueiam permissões herdadas ou via PUBLIC.
drop policy if exists ppads_anon_sem_insert on public.local;
create policy ppads_anon_sem_insert on public.local
  as restrictive for insert to anon with check (false);
drop policy if exists ppads_anon_sem_update on public.local;
create policy ppads_anon_sem_update on public.local
  as restrictive for update to anon using (false) with check (false);
drop policy if exists ppads_anon_sem_delete on public.local;
create policy ppads_anon_sem_delete on public.local
  as restrictive for delete to anon using (false);

drop policy if exists ppads_anon_sem_insert on public.bloqueio_local;
create policy ppads_anon_sem_insert on public.bloqueio_local
  as restrictive for insert to anon with check (false);
drop policy if exists ppads_anon_sem_update on public.bloqueio_local;
create policy ppads_anon_sem_update on public.bloqueio_local
  as restrictive for update to anon using (false) with check (false);
drop policy if exists ppads_anon_sem_delete on public.bloqueio_local;
create policy ppads_anon_sem_delete on public.bloqueio_local
  as restrictive for delete to anon using (false);

commit;
