-- Inscrições: quem opera é quem está logado.
-- Rode DEPOIS de 20261026_inscricoes_permissoes_conflito.sql e das migrations de 22–23/11
-- (precisa de public.usuario.auth_user_id). Pode ser executado mais de uma vez.
--
-- A 20261026 recebe o operador em p_ator e avisava do limite: "a identidade não é comprovada
-- pelo banco; com Supabase Auth, basta trocar p_ator por auth.uid()". Hoje o login é pelo
-- Supabase Auth, e sem essa troca um aluno logado podia informar o id de um professor em
-- p_ator e operar inscrições de outras pessoas (teste B09 de docs/evidencias-testes/2026-11-26).
--
-- O que muda: p_ator precisa ser o usuário da sessão (auth.uid()). As assinaturas, as regras
-- por perfil e as mensagens continuam as mesmas; o front não muda.

begin;

-- Usuário do app correspondente à sessão do Supabase Auth (null se não houver sessão).
create or replace function public._ator_da_sessao()
returns uuid language sql stable security definer set search_path = public as $$
  select u.id from public.usuario u where u.auth_user_id = auth.uid();
$$;
revoke all on function public._ator_da_sessao() from public, anon, authenticated;

-- null = autorizado; senão, o jsonb de recusa. (Mesmo corpo da 20261026 + conferência da sessão.)
create or replace function public._autorizar_inscricao(p_acao text, p_ator uuid, p_dono uuid)
returns jsonb language plpgsql stable as $$
declare
  v_perfil text := public._perfil(p_ator);
begin
  if p_ator is null or p_ator is distinct from public._ator_da_sessao() then
    return jsonb_build_object('ok', false, 'rn', 'PERM', 'msg', 'Seu perfil não permite operar inscrições.');
  end if;
  if v_perfil is null then
    return jsonb_build_object('ok', false, 'rn', 'PERM', 'msg', 'Seu perfil não permite operar inscrições.');
  end if;
  if v_perfil in ('professor', 'organizador') then return null; end if;
  if p_acao = 'promover' then
    return jsonb_build_object('ok', false, 'rn', 'PERM',
      'msg', 'Somente a organização pode promover alguém da fila de espera.');
  end if;
  if p_ator is distinct from p_dono then
    return jsonb_build_object('ok', false, 'rn', 'PERM', 'msg',
      case when p_acao = 'inscrever' then 'Você só pode se inscrever em seu próprio nome.'
           else 'Esta inscrição não pertence a você.' end);
  end if;
  return null;
end $$;
revoke all on function public._autorizar_inscricao(text, uuid, uuid) from public, anon, authenticated;

-- marcar: feito pela equipe ao remarcar a atividade. (Mesmo corpo da 20261026 + conferência da sessão.)
create or replace function public.marcar_reconfirmacao(p_inscricoes uuid[], p_ator uuid default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if p_ator is null or p_ator is distinct from public._ator_da_sessao()
     or coalesce(public._perfil(p_ator), '') not in ('professor', 'organizador') then
    raise exception 'Somente a organização pode pedir reconfirmação.' using errcode = '42501';
  end if;
  update public.inscricao
     set reconfirmacao_pendente = true, remarcada_em = now()
   where id = any(p_inscricoes) and status in ('confirmada', 'espera');
  get diagnostics n = row_count;
  return n;
end $$;

-- Supabase: recarrega o cache do PostgREST.
notify pgrst, 'reload schema';

commit;
