-- Alinha os papéis persistidos no Supabase com os valores esperados pelo app.
-- Mapeamento atual: VALIDADOR -> professor, ORGANIZADOR -> organizador,
-- PARTICIPANTE -> aluno. U1 e U2 são os gestores no seed da aplicação.

begin;

alter table public.usuario
  drop constraint if exists usuario_perfil_check;

update public.usuario
set perfil = case perfil
  when 'VALIDADOR' then 'professor'
  when 'ORGANIZADOR' then 'organizador'
  when 'PARTICIPANTE' then 'aluno'
  else perfil
end
where perfil in ('VALIDADOR', 'ORGANIZADOR', 'PARTICIPANTE');

alter table public.usuario
  add constraint usuario_perfil_check
  check (perfil is null or perfil in ('aluno', 'organizador', 'professor'));

commit;
