/* Gera supabase/seed_base.sql a partir de js/data/seed.js (usuários, locais, bloqueios, eventos,
   organizadores e atividades de demonstração).
   node testes/_ambiente-node.js testes/_gerar-seed-base.js > supabase/seed_base.sql */
load('testes/_carregar.js'); carregarDominio();
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const S = DB.seed();
const q = v => v == null ? 'null' : "'" + String(v).replace(/'/g, "''") + "'";
const n = v => v == null ? 'null' : String(v);
const b = v => v ? 'true' : 'false';
const tsLocal = v => v == null ? 'null' : "(" + q(v) + "::timestamp at time zone 'America/Sao_Paulo')";
const diaIni = d => tsLocal(d + 'T00:00');
const diaFim = d => tsLocal(d + 'T23:59:59.999');
const bloco = (linhas) => linhas.join(',\n');

const usuarios = S.usuarios.filter(u => /^U\d+$/.test(u.id));
const locais = S.locais;
const bloqueios = S.locais.flatMap(l => (l.bloqueios || []).map(x => ({ l: l.id, x })));

console.log(`-- Dados de demonstração das seis tabelas do app (gerado de js/data/seed.js).
-- Ordem: roda ANTES de seed_inscricoes.sql. Pode rodar mais de uma vez (on conflict do nothing).
-- Requer as colunas usadas pelo app (legacy_id em todas; usuario.cargo/unidade/cracha/stricto;
-- local.tipo/predio/edificio/sala; evento.sigla/modalidade/status/publico/cor/voluntariado_habilitado;
-- atividade.categoria/modalidade/link/vagas/carga_horaria/fila_habilitada/permite_cancelamento/
-- status/liberar_link_min/convidados/exige_presenca_para_certificado).

begin;

-- O local digital (Teams) não tem capacidade física.
alter table public.local alter column capacidade drop not null;
-- O usuário U16 (Renato) existe sem perfil, para demonstrar o acesso restrito (US01).
alter table public.usuario alter column perfil drop not null;

insert into public.usuario
  (legacy_id, identificacao_institucional, nome, email, perfil, cargo, unidade, cracha, stricto)
values
${bloco(usuarios.map(u => '  (' + [q(u.id), q(u.ra), q(u.nome), q(u.email), q(u.perfil), q(u.cargo), q(u.unidade), q(u.cracha), b(u.stricto)].join(', ') + ')'))}
on conflict (legacy_id) do nothing;

insert into public.local
  (legacy_id, nome, tipo, capacidade, recursos, ativo, predio, edificio, sala)
values
${bloco(locais.map(l => '  (' + [q(l.id), q(l.nome), q(l.tipo), n(l.capacidade), q(l.recursos), b(l.ativo !== false), q(l.predio), q(l.edificio), q(l.sala)].join(', ') + ')'))}
on conflict (legacy_id) do nothing;

insert into public.bloqueio_local (legacy_id, local_id, data_inicio, data_fim, motivo)
select v.legacy_id, l.id, v.ini::timestamptz, v.fim::timestamptz, v.motivo
from (values
${bloco(bloqueios.map(({ l, x }) => '  (' + [q(x.id), q(l), tsLocal(x.inicio), tsLocal(x.fim), q(x.motivo)].join(', ') + ')'))}
) as v(legacy_id, local_legacy, ini, fim, motivo)
join public.local l on l.legacy_id = v.local_legacy
on conflict (legacy_id) do nothing;

insert into public.evento
  (legacy_id, titulo, descricao, data_inicio, data_fim, responsavel_id, sigla, modalidade, status, publico, cor, voluntariado_habilitado)
select v.legacy_id, v.titulo, v.descricao, v.ini::timestamptz, v.fim::timestamptz, u.id, v.sigla, v.modalidade, v.status, v.publico, v.cor, v.vol
from (values
${bloco(S.eventos.map(e => '  (' + [q(e.id), q(e.titulo), q(e.descricao), diaIni(e.dataInicio), diaFim(e.dataFim), q(e.organizadorId), q(e.sigla), q(e.modalidade), q(e.status), q(e.publico), q(e.cor), b(e.voluntariadoHabilitado)].join(', ') + ')'))}
) as v(legacy_id, titulo, descricao, ini, fim, resp_legacy, sigla, modalidade, status, publico, cor, vol)
join public.usuario u on u.legacy_id = v.resp_legacy
on conflict (legacy_id) do nothing;

insert into public.evento_organizador (evento_id, usuario_id)
select e.id, u.id
from (values
${bloco(S.eventos.flatMap(e => (e.organizadores || []).map(o => '  (' + q(e.id) + ', ' + q(o) + ')')))}
) as v(evento_legacy, usuario_legacy)
join public.evento e on e.legacy_id = v.evento_legacy
join public.usuario u on u.legacy_id = v.usuario_legacy
on conflict do nothing;

insert into public.atividade
  (legacy_id, evento_id, local_id, titulo, descricao, data_inicio, data_fim, categoria, modalidade, link, vagas,
   carga_horaria, fila_habilitada, permite_cancelamento, status, liberar_link_min, convidados, exige_presenca_para_certificado)
select v.legacy_id, e.id, l.id, v.titulo, v.descricao, v.ini::timestamptz, v.fim::timestamptz, v.categoria, v.modalidade, v.link,
       v.vagas::int, v.carga::numeric, v.fila, v.cancela, v.status, v.liberar::int, v.convidados, v.exige
from (values
${bloco(S.atividades.map(a => '  (' + [q(a.id), q(a.eventoId), q(a.localId), q(a.titulo), q(a.descricao), tsLocal(a.inicio), tsLocal(a.fim), q(a.categoria), q(a.modalidade), q(a.link), n(a.vagas), n(a.cargaHoraria), b(a.filaHabilitada), b(a.permiteCancelamento !== false), q(a.status), n(a.liberarLinkMin), q(a.convidados), b(a.exigePresencaParaCertificado !== false)].join(', ') + ')'))}
) as v(legacy_id, evento_legacy, local_legacy, titulo, descricao, ini, fim, categoria, modalidade, link, vagas,
       carga, fila, cancela, status, liberar, convidados, exige)
join public.evento e on e.legacy_id = v.evento_legacy
join public.local  l on l.legacy_id = v.local_legacy
on conflict (legacy_id) do nothing;

commit;`);
