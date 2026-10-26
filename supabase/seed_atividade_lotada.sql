-- Demonstração da fila de espera: atividade A14 já com a lotação máxima.
-- A aluna Isadora Castelo (U5) NÃO está inscrita: ao tentar se inscrever pelo app, a
-- atividade está lotada e ela entra na fila de espera (posição 1).
--
-- Rode DEPOIS de seed_base.sql e seed_inscricoes.sql (usa o evento E3, o local L3 e os
-- participantes sintéticos S1–S10). Pode ser executado mais de uma vez: ele também
-- volta a A14 ao estado inicial (remove inscrições feitas nela em testes, inclusive a da Isadora).

begin;

-- Ciclo de Palestras de Extensão (E3, até 25/11), na Sala 305; 10 vagas, fila habilitada.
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

-- Ponto de partida da demonstração: só os 10 sintéticos, todos confirmados.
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
       ('2026-10-2' || (n % 5) || 'T10:00')::timestamp at time zone 'America/Sao_Paulo'
from public.atividade a
join (select legacy_id, id, substr(legacy_id, 2)::int as n
        from public.usuario where legacy_id in ('S1','S2','S3','S4','S5','S6','S7','S8','S9','S10')) u on true
where a.legacy_id = 'A14'
on conflict do nothing;

commit;

-- Conferência: deve mostrar 10 confirmadas, 0 na fila e nenhuma linha da Isadora.
select a.titulo, a.vagas,
       count(*) filter (where i.status = 'confirmada')                    as confirmadas,
       count(*) filter (where i.status = 'espera')                        as na_fila,
       count(*) filter (where u.legacy_id = 'U5')                         as inscricoes_isadora
from public.atividade a
left join public.inscricao i on i.atividade_id = a.id
left join public.usuario   u on u.id = i.usuario_id
where a.legacy_id = 'A14'
group by a.titulo, a.vagas;
