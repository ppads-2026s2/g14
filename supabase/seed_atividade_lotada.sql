-- Demonstração da fila de espera: atividade A14 já com a lotação máxima.
--
-- A aluna Isadora Castelo (U5) NÃO está inscrita. Ao tentar se inscrever pelo app, a atividade
-- está lotada (10/10) e ela entra na fila de espera, posição 1. Se um dos 10 inscritos cancelar,
-- ela é promovida automaticamente.
--
-- Rode DEPOIS de seed_base.sql, seed_inscricoes.sql e das migrations 20261025 e 20261026
-- (usa o evento E3, o local L3, a aluna U5 e os participantes sintéticos S1–S10).
-- Pode ser executado de novo para RECOMEÇAR a demonstração: volta a A14 ao estado inicial
-- (apaga as inscrições feitas nela depois, inclusive a da Isadora).
--
-- Se algum pré-requisito faltar, o script para com uma mensagem explicando o que fazer.

begin;

do $$
declare
  v_titulo constant text := 'Mesa de carreira: primeiro estágio em tecnologia';
  v_existente text;
  v_fim timestamptz := '2026-11-12T21:00'::timestamp at time zone 'America/Sao_Paulo';
begin
  -- 1) o id A14 já existe com OUTRA atividade (ex.: criada à mão)? Não mexe nela.
  select titulo into v_existente from public.atividade where legacy_id = 'A14';
  if v_existente is not null and v_existente <> v_titulo then
    raise exception 'O legacy_id A14 já pertence à atividade "%". Troque ''A14'' por um id livre neste arquivo (ex.: A30) ou renomeie/apague aquela atividade.', v_existente;
  end if;

  -- 2) a data precisa estar no futuro, senão a atividade nasce "encerrada" e ninguém entra na fila
  if v_fim < now() then
    raise exception 'A data da A14 (12/11/2026) já passou. Altere as datas deste arquivo para uma data futura dentro do período do evento E3.';
  end if;

  -- 3) pré-requisitos
  if not exists (select 1 from public.evento where legacy_id = 'E3') then
    raise exception 'Evento E3 não encontrado. Rode seed_base.sql antes.';
  end if;
  if not exists (select 1 from public.local where legacy_id = 'L3') then
    raise exception 'Local L3 não encontrado. Rode seed_base.sql antes.';
  end if;
  if not exists (select 1 from public.usuario where legacy_id = 'U5' and perfil = 'aluno') then
    raise exception 'Aluna U5 (Isadora Castelo) não encontrada. Rode seed_base.sql antes.';
  end if;
  if (select count(*) from public.usuario where legacy_id in ('S1','S2','S3','S4','S5','S6','S7','S8','S9','S10')) < 10 then
    raise exception 'Faltam os participantes sintéticos S1–S10. Rode seed_inscricoes.sql antes.';
  end if;
end $$;

-- Ciclo de Palestras de Extensão (E3, até 25/11), Sala 305; 10 vagas, fila habilitada.
-- Quinta, 12/11/2026, 19h–21h: não coincide com nenhuma outra inscrição da Isadora.
insert into public.atividade
  (legacy_id, evento_id, local_id, titulo, descricao, data_inicio, data_fim, categoria, modalidade, link, vagas,
   carga_horaria, fila_habilitada, permite_cancelamento, status, liberar_link_min, convidados, exige_presenca_para_certificado)
select 'A14', e.id, l.id,
       'Mesa de carreira: primeiro estágio em tecnologia',
       'Conversa com ex-alunos da FCI sobre processos seletivos, entrevistas técnicas e primeiros meses de estágio. Turma reduzida, com vagas limitadas.',
       ('2026-11-12T19:00'::timestamp at time zone 'America/Sao_Paulo'),
       ('2026-11-12T21:00'::timestamp at time zone 'America/Sao_Paulo'),
       'palestra', 'presencial', '', 10, 2, true, true, 'aberta', 60,
       'Ex-alunos da FCI (Itaú, Nubank e Totvs)', true
from public.evento e, public.local l
where e.legacy_id = 'E3' and l.legacy_id = 'L3'
on conflict (legacy_id) do nothing;

-- Garante os parâmetros do cenário mesmo se a A14 já existia de uma execução anterior
-- (vagas = 10, fila ligada, aberta). Não altera título, datas nem outros campos.
update public.atividade
   set vagas = 10, fila_habilitada = true, permite_cancelamento = true, status = 'aberta'
 where legacy_id = 'A14';

-- Ponto de partida: só os 10 sintéticos, todos confirmados.
-- (remove a Isadora e qualquer outra inscrição feita em testes anteriores na A14)
delete from public.inscricao
where atividade_id = (select id from public.atividade where legacy_id = 'A14')
  and (legacy_id is null or legacy_id not like 'I-A14-S%');
update public.inscricao
   set status = 'confirmada', posicao = null, cancelada_em = null, promovida_em = null
 where legacy_id like 'I-A14-S%' and status <> 'confirmada';

-- Lota as 10 vagas com os participantes sintéticos S1–S10.
insert into public.inscricao (legacy_id, atividade_id, usuario_id, status, codigo_checkin, criada_em)
select 'I-A14-' || u.legacy_id, a.id, u.id, 'confirmada', public._codigo_checkin(),
       ('2026-10-2' || (u.n % 5) || 'T10:00')::timestamp at time zone 'America/Sao_Paulo'
from public.atividade a
join (select legacy_id, id, substr(legacy_id, 2)::int as n
        from public.usuario where legacy_id in ('S1','S2','S3','S4','S5','S6','S7','S8','S9','S10')) u on true
where a.legacy_id = 'A14'
on conflict do nothing;

commit;

-- Conferência: deve mostrar 10 confirmadas, 0 na fila e 0 inscrições da Isadora.
select a.titulo, a.vagas,
       count(*) filter (where i.status = 'confirmada')  as confirmadas,
       count(*) filter (where i.status = 'espera')      as na_fila,
       count(*) filter (where u.legacy_id = 'U5')       as inscricoes_isadora
from public.atividade a
left join public.inscricao i on i.atividade_id = a.id
left join public.usuario   u on u.id = i.usuario_id
where a.legacy_id = 'A14'
group by a.titulo, a.vagas;
