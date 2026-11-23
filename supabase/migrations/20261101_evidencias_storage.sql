-- Materiais dos eventos (fotos, slides, PDFs, vídeos) com arquivos no Supabase Storage.
--
-- Modelo de segurança (o app ainda não usa Supabase Auth: o front usa a chave anon e uma
-- sessão simulada; mesmo padrão de 20261025_inscricoes.sql):
--   * public.evidencia: leitura direta só de materiais PUBLICADOS; nenhuma escrita direta.
--   * Escritas e leitura de rascunhos só pelas funções abaixo (security definer), que conferem
--     o perfil do usuário no banco:
--       - organizador  -> envia (sempre como rascunho) para eventos que organiza
--       - professor    -> (administrador) envia, publica, oculta e remove
--       - demais       -> só veem publicados
--   * Storage (bucket privado "evidencias"):
--       - leitura de arquivo: só se existir registro PUBLICADO apontando para ele
--       - envio: permitido em eventos/<evento>/..., limitado por tipo e tamanho do bucket
--       - exclusão: só de arquivo SEM registro (órfão). Como o registro é removido antes
--         (pela função remover_evidencia, que exige administrador), ninguém apaga arquivo
--         de material existente.
--
-- LIMITAÇÃO CONHECIDA: sem Supabase Auth, p_usuario vem do navegador e pode ser forjado.
-- Ver o bloco "Quando o app adotar Supabase Auth" no fim do arquivo.

begin;

-- ------------------------------------------------------------------
-- Tabela
-- ------------------------------------------------------------------
create table if not exists public.evidencia (
  id            uuid primary key default gen_random_uuid(),
  evento_id     uuid not null references public.evento(id) on delete cascade,
  atividade_id  uuid references public.atividade(id) on delete set null,
  nome          text not null check (btrim(nome) <> ''),   -- título exibido
  nome_original text not null,                             -- nome do arquivo enviado
  tipo          text not null,                             -- MIME type
  tamanho       bigint not null check (tamanho > 0 and tamanho <= 52428800),
  storage_path  text not null unique,
  publicado     boolean not null default false,
  descricao     text,
  autor_id      uuid references public.usuario(id) on delete set null,
  criado_em     timestamptz not null default now(),
  publicado_em  timestamptz
);

create index if not exists evidencia_evento_idx    on public.evidencia (evento_id, criado_em desc);
create index if not exists evidencia_atividade_idx on public.evidencia (atividade_id) where atividade_id is not null;

alter table public.evidencia enable row level security;

drop policy if exists evidencia_leitura_publicados on public.evidencia;
create policy evidencia_leitura_publicados on public.evidencia
  for select to anon, authenticated using (publicado);

revoke all on public.evidencia from anon, authenticated;
grant select on public.evidencia to anon, authenticated;

-- ------------------------------------------------------------------
-- Bucket privado: 50 MB por arquivo e apenas os tipos aceitos pelo app
-- ------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidencias', 'evidencias', false, 52428800,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'video/mp4', 'video/webm'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ------------------------------------------------------------------
-- Políticas do Storage
-- ------------------------------------------------------------------
drop policy if exists evidencias_storage_leitura on storage.objects;
create policy evidencias_storage_leitura on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'evidencias'
    and exists (select 1 from public.evidencia e
                where e.storage_path = storage.objects.name and e.publicado)
  );

drop policy if exists evidencias_storage_envio on storage.objects;
create policy evidencias_storage_envio on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'evidencias' and name like 'eventos/%');

drop policy if exists evidencias_storage_exclusao_orfaos on storage.objects;
create policy evidencias_storage_exclusao_orfaos on storage.objects
  for delete to anon, authenticated
  using (
    bucket_id = 'evidencias'
    and not exists (select 1 from public.evidencia e where e.storage_path = storage.objects.name)
  );

-- ------------------------------------------------------------------
-- Auxiliares (não expostas)
-- ------------------------------------------------------------------
create or replace function public._perfil_de(p_usuario uuid)
returns text language sql stable security definer set search_path = public as $$
  select perfil from public.usuario where id = p_usuario;
$$;

create or replace function public._organiza_evento(p_usuario uuid, p_evento uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.evento e
    where e.id = p_evento
      and (e.responsavel_id = p_usuario
           or exists (select 1 from public.evento_organizador eo
                      where eo.evento_id = e.id and eo.usuario_id = p_usuario))
  );
$$;

create or replace function public._mimes_evidencia()
returns text[] language sql immutable as $$
  select array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'video/mp4', 'video/webm'
  ];
$$;

-- ------------------------------------------------------------------
-- listar_evidencias: publicados para todos; rascunhos só para administrador
-- (todos) e organizador (dos eventos que organiza). p_usuario pode ser null.
-- ------------------------------------------------------------------
create or replace function public.listar_evidencias(p_usuario uuid default null)
returns setof public.evidencia
language sql stable security definer set search_path = public as $$
  select e.* from public.evidencia e
  where e.publicado
     or public._perfil_de(p_usuario) = 'professor'
     or (public._perfil_de(p_usuario) = 'organizador' and public._organiza_evento(p_usuario, e.evento_id))
  order by e.criado_em desc;
$$;

-- ------------------------------------------------------------------
-- registrar_evidencia: chamada DEPOIS do upload do arquivo para o Storage.
-- Organizador sempre grava como rascunho; só administrador pode gravar já publicado.
-- ------------------------------------------------------------------
create or replace function public.registrar_evidencia(
  p_usuario uuid, p_evento uuid, p_atividade uuid,
  p_nome text, p_nome_original text, p_tipo text, p_tamanho bigint,
  p_storage_path text, p_descricao text default null, p_publicado boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_perfil text := public._perfil_de(p_usuario);
  v_pub boolean;
  nova public.evidencia%rowtype;
begin
  if v_perfil is null or v_perfil not in ('professor', 'organizador') then
    return jsonb_build_object('ok', false, 'msg', 'Você não tem permissão para enviar materiais.');
  end if;
  if p_evento is null or not exists (select 1 from public.evento where id = p_evento) then
    return jsonb_build_object('ok', false, 'msg', 'O material precisa estar associado a um evento válido.');
  end if;
  if v_perfil = 'organizador' and not public._organiza_evento(p_usuario, p_evento) then
    return jsonb_build_object('ok', false, 'msg', 'Você só pode enviar materiais para eventos que organiza.');
  end if;
  if p_atividade is not null
     and not exists (select 1 from public.atividade where id = p_atividade and evento_id = p_evento) then
    return jsonb_build_object('ok', false, 'msg', 'A atividade não pertence ao evento selecionado.');
  end if;
  if coalesce(btrim(p_nome), '') = '' or coalesce(btrim(p_nome_original), '') = '' then
    return jsonb_build_object('ok', false, 'msg', 'Informe o nome do material.');
  end if;
  if p_tipo is null or not (p_tipo = any (public._mimes_evidencia())) then
    return jsonb_build_object('ok', false, 'msg', 'Tipo de arquivo não permitido.');
  end if;
  if p_tamanho is null or p_tamanho <= 0 or p_tamanho > 52428800
     or (p_tipo like 'image/%' and p_tamanho > 10485760) then
    return jsonb_build_object('ok', false, 'msg', 'Tamanho do arquivo acima do limite permitido.');
  end if;
  if p_storage_path is null or p_storage_path not like 'eventos/' || p_evento::text || '/%' then
    return jsonb_build_object('ok', false, 'msg', 'Caminho de armazenamento inválido.');
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'evidencias' and name = p_storage_path) then
    return jsonb_build_object('ok', false, 'msg', 'O arquivo não foi encontrado no armazenamento.');
  end if;

  v_pub := v_perfil = 'professor' and coalesce(p_publicado, false);

  insert into public.evidencia (evento_id, atividade_id, nome, nome_original, tipo, tamanho,
                                storage_path, publicado, descricao, autor_id, publicado_em)
  values (p_evento, p_atividade, btrim(p_nome), p_nome_original, p_tipo, p_tamanho,
          p_storage_path, v_pub, nullif(btrim(coalesce(p_descricao, '')), ''), p_usuario,
          case when v_pub then now() end)
  returning * into nova;

  return jsonb_build_object('ok', true, 'id', nova.id, 'publicado', nova.publicado);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'msg', 'Este arquivo já foi registrado.');
end $$;

-- ------------------------------------------------------------------
-- alterar_publicacao_evidencia: publicar / ocultar (somente administrador)
-- ------------------------------------------------------------------
create or replace function public.alterar_publicacao_evidencia(
  p_usuario uuid, p_id uuid, p_publicado boolean
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public._perfil_de(p_usuario) is distinct from 'professor' then
    return jsonb_build_object('ok', false, 'msg', 'Apenas administradores podem publicar ou ocultar materiais.');
  end if;
  update public.evidencia
     set publicado = coalesce(p_publicado, false),
         publicado_em = case when coalesce(p_publicado, false) then now() else null end
   where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'Material não encontrado.');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------
-- remover_evidencia: apaga o registro (somente administrador) e devolve o caminho,
-- para o front apagar o arquivo no Storage (agora órfão, logo removível).
-- ------------------------------------------------------------------
create or replace function public.remover_evidencia(p_usuario uuid, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_path text;
begin
  if public._perfil_de(p_usuario) is distinct from 'professor' then
    return jsonb_build_object('ok', false, 'msg', 'Apenas administradores podem remover materiais.');
  end if;
  delete from public.evidencia where id = p_id returning storage_path into v_path;
  if v_path is null then
    return jsonb_build_object('ok', false, 'msg', 'Material não encontrado.');
  end if;
  return jsonb_build_object('ok', true, 'storage_path', v_path);
end $$;

-- ------------------------------------------------------------------
-- Permissões de execução
-- ------------------------------------------------------------------
revoke all on function public._perfil_de(uuid)                 from public, anon, authenticated;
revoke all on function public._organiza_evento(uuid, uuid)     from public, anon, authenticated;
revoke all on function public._mimes_evidencia()               from public, anon, authenticated;

revoke all on function public.listar_evidencias(uuid)          from public;
revoke all on function public.registrar_evidencia(uuid, uuid, uuid, text, text, text, bigint, text, text, boolean) from public;
revoke all on function public.alterar_publicacao_evidencia(uuid, uuid, boolean) from public;
revoke all on function public.remover_evidencia(uuid, uuid)    from public;
grant execute on function public.listar_evidencias(uuid)       to anon, authenticated;
grant execute on function public.registrar_evidencia(uuid, uuid, uuid, text, text, text, bigint, text, text, boolean) to anon, authenticated;
grant execute on function public.alterar_publicacao_evidencia(uuid, uuid, boolean) to anon, authenticated;
grant execute on function public.remover_evidencia(uuid, uuid) to anon, authenticated;

commit;

-- ==================================================================
-- Quando o app adotar Supabase Auth
-- ==================================================================
-- 1) Vincule public.usuario ao auth.users (ex.: coluna auth_id uuid unique).
-- 2) Troque o parâmetro p_usuario das funções por um lookup de auth.uid():
--      select id from public.usuario where auth_id = auth.uid()
-- 3) Remova 'anon' dos grants e das políticas acima (use só 'authenticated').
-- 4) Com isso, a leitura de rascunhos no Storage também pode ser liberada a
--    administradores/organizadores (hoje só materiais publicados têm URL assinada).
