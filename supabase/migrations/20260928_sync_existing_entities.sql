-- Prepara as seis tabelas existentes para a integração do frontend.
-- Esta migração não cria tabelas nem adiciona restrição de sobreposição de horários.

begin;

alter table public.usuario
  add column if not exists cargo text,
  add column if not exists unidade text,
  add column if not exists cracha text,
  add column if not exists stricto boolean;

alter table public.local
  add column if not exists tipo text,
  add column if not exists predio text,
  add column if not exists edificio text,
  add column if not exists sala text;

-- O local digital não tem capacidade física; preserva essa distinção no modelo do app.
update public.local
set tipo = case when capacidade is null then 'digital' else 'fisico' end
where tipo is null or btrim(tipo) = '';

alter table public.local alter column tipo set default 'fisico';

-- Chaves estáveis usadas para sincronizar os IDs legados (U2, L8, E2, A9 etc.).
create unique index if not exists usuario_legacy_id_uidx on public.usuario (legacy_id);
create unique index if not exists local_legacy_id_uidx on public.local (legacy_id);
create unique index if not exists bloqueio_local_legacy_id_uidx on public.bloqueio_local (legacy_id);
create unique index if not exists evento_legacy_id_uidx on public.evento (legacy_id);
create unique index if not exists atividade_legacy_id_uidx on public.atividade (legacy_id);
create unique index if not exists evento_organizador_par_uidx
  on public.evento_organizador (evento_id, usuario_id);

commit;
