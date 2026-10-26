-- Dados de demonstração das seis tabelas do app (gerado de js/data/seed.js).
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
  ('U1', null, 'Daniela Ferreira', 'daniela.ferreira@mackenzie.br', 'professor', 'Diretora da FCI', 'FCI', '04A1B2C3', false),
  ('U2', null, 'Cássia Moreira', 'cassia.moreira@mackenzie.br', 'professor', 'Coordenadora de Extensão', 'FCI', '04B2C3D4', false),
  ('U3', null, 'Elisângela Souza', 'elisangela.souza@mackenzie.br', 'organizador', 'Apoio à Coordenação de Extensão', 'FCI', '04C3D4E5', false),
  ('U4', null, 'Bruno Tavares', 'bruno.tavares@mackenzie.br', 'organizador', 'Equipe de apoio / Check-in', 'FCI', '04D4E5F6', false),
  ('U5', '32210455', 'Isadora Castelo', 'isadora.castelo@mackenzista.br', 'aluno', 'Aluna — Ciência da Computação', 'FCI', '04E5F6A1', false),
  ('U6', '32215588', 'Lucas Prado', 'lucas.prado@mackenzista.br', 'aluno', 'Aluno — Sistemas de Informação', 'FCI', '04F6A1B2', false),
  ('U7', '32219911', 'Marina Okamoto', 'marina.okamoto@mackenzista.br', 'aluno', 'Aluna — Análise e Des. Sistemas', 'FCI', '04A7B8C9', false),
  ('U8', '32213377', 'Rafael Nogueira', 'rafael.nogueira@mackenzista.br', 'aluno', 'Aluno — Engenharia de Software', 'FCI', '04B8C9D1', false),
  ('U9', '32217744', 'Beatriz Lima', 'beatriz.lima@mackenzista.br', 'aluno', 'Aluna — Ciência de Dados', 'FCI', '04C9D1E2', false),
  ('U10', '32211122', 'Thiago Rocha', 'thiago.rocha@mackenzista.br', 'aluno', 'Aluno — Ciência da Computação', 'FCI', '04D1E2F3', false),
  ('U11', '31900021', 'Camila Ferraz', 'camila.ferraz@mackenzista.br', 'aluno', 'Aluna — Mestrado (stricto sensu)', 'FCI', '04E2F3A4', true),
  ('U12', '32104466', 'Pedro Antunes', 'pedro.antunes@mackenzista.br', 'aluno', 'Aluno — Direito', 'FDIR', '04F3A4B5', false),
  ('U13', '32106699', 'Juliana Reis', 'juliana.reis@mackenzista.br', 'aluno', 'Aluna — Engenharia Elétrica', 'EE', '04A4B5C6', false),
  ('U14', '32212233', 'Gustavo Marques', 'gustavo.marques@mackenzista.br', 'aluno', 'Aluno — Sistemas de Informação', 'FCI', '04B5C6D7', false),
  ('U15', '32218855', 'Larissa Antunes', 'larissa.antunes@mackenzista.br', 'aluno', 'Aluna — Ciência da Computação', 'FCI', '04C6D7E8', false),
  ('U16', '32220099', 'Renato Vieira', 'renato.vieira@mackenzista.br', null, 'Cadastro em regularização', 'FCI', '04D7E8F9', false)
on conflict (legacy_id) do nothing;

insert into public.local
  (legacy_id, nome, tipo, capacidade, recursos, ativo, predio, edificio, sala)
values
  ('L1', 'Auditório Ruy Barbosa', 'fisico', 400, 'Projetor, som, transmissão', true, 'Prédio 19', 'Ed. Ashbel Green Simonton', 'Térreo'),
  ('L2', 'Anfiteatro da FCI', 'fisico', 180, 'Projetor, som', true, 'Prédio 31', 'Ed. Paulo Breda Filho', '1º andar'),
  ('L3', 'Sala 305', 'fisico', 60, 'Projetor, quadro', true, 'Prédio 31', 'Ed. Paulo Breda Filho', '3º andar'),
  ('L4', 'Laboratório de Informática 12', 'fisico', 40, '40 estações, projetor', true, 'Prédio 33', 'Ed. Rev. Matthias Gomes dos Santos', '2º andar'),
  ('L5', 'Sala 208', 'fisico', 50, 'Projetor', true, 'Prédio 31', 'Ed. Paulo Breda Filho', '2º andar'),
  ('L6', 'Praça de Convivência', 'fisico', 250, 'Espaço aberto, tomadas', true, 'Prédio 19', 'Ed. Ashbel Green Simonton', 'Térreo'),
  ('L7', 'Sala 101 (desativada)', 'fisico', 35, '—', false, 'Prédio 41', 'Ed. João Calvino', '1º andar'),
  ('L8', 'Microsoft Teams — FCI', 'digital', null, 'Sala virtual institucional', true, '—', '', '—')
on conflict (legacy_id) do nothing;

insert into public.bloqueio_local (legacy_id, local_id, data_inicio, data_fim, motivo)
select v.legacy_id, l.id, v.ini::timestamptz, v.fim::timestamptz, v.motivo
from (values
  ('B1', 'L1', ('2026-09-14T08:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-09-16T22:00'::timestamp at time zone 'America/Sao_Paulo'), 'Manutenção do sistema de som')
) as v(legacy_id, local_legacy, ini, fim, motivo)
join public.local l on l.legacy_id = v.local_legacy
on conflict (legacy_id) do nothing;

insert into public.evento
  (legacy_id, titulo, descricao, data_inicio, data_fim, responsavel_id, sigla, modalidade, status, publico, cor, voluntariado_habilitado)
select v.legacy_id, v.titulo, v.descricao, v.ini::timestamptz, v.fim::timestamptz, u.id, v.sigla, v.modalidade, v.status, v.publico, v.cor, v.vol
from (values
  ('E1', 'WTT 2026 — Week Tech & Trends', 'Semana de tecnologia e tendências da FCI, com palestras de convidados nacionais e internacionais, workshops práticos e sessões de carreira.', ('2026-04-13T00:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-04-17T23:59:59.999'::timestamp at time zone 'America/Sao_Paulo'), 'U2', 'WTT', 'hibrido', 'realizado', 'Alunos da FCI e demais unidades', '#1a5fb4', true),
  ('E2', 'Semana de Tecnologia e Inovação 2026', 'Principal evento do segundo semestre da FCI. Reúne palestras, oficinas, hackathon e mostra de projetos, com participação de alunos de toda a universidade.', ('2026-10-05T00:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-10-09T23:59:59.999'::timestamp at time zone 'America/Sao_Paulo'), 'U2', 'STI', 'hibrido', 'publicado', 'Toda a universidade', '#a8141f', true),
  ('E3', 'Ciclo de Palestras de Extensão — 2º semestre', 'Encontros quinzenais com profissionais do mercado e pesquisadores convidados, abertos a toda a comunidade acadêmica.', ('2026-08-26T00:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-11-25T23:59:59.999'::timestamp at time zone 'America/Sao_Paulo'), 'U3', 'CPE', 'presencial', 'publicado', 'Alunos da FCI', '#0f7a4d', false),
  ('E4', 'Hackathon FCI 2026', 'Maratona de programação de 30 horas com desafios propostos por empresas parceiras.', ('2026-09-19T00:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-09-20T23:59:59.999'::timestamp at time zone 'America/Sao_Paulo'), 'U2', 'HACK', 'presencial', 'publicado', 'Alunos da FCI', '#8a5a00', true),
  ('E5', 'Jornada de Pós-Graduação (stricto sensu)', 'Sessões de apresentação de pesquisa dos programas de mestrado e doutorado, com registro de APO.', ('2026-09-09T00:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-09-10T23:59:59.999'::timestamp at time zone 'America/Sao_Paulo'), 'U3', 'JPG', 'presencial', 'publicado', 'Pós-graduação', '#5a2d82', true)
) as v(legacy_id, titulo, descricao, ini, fim, resp_legacy, sigla, modalidade, status, publico, cor, vol)
join public.usuario u on u.legacy_id = v.resp_legacy
on conflict (legacy_id) do nothing;

insert into public.evento_organizador (evento_id, usuario_id)
select e.id, u.id
from (values
  ('E1', 'U2'),
  ('E1', 'U3'),
  ('E2', 'U2'),
  ('E2', 'U3'),
  ('E2', 'U4'),
  ('E3', 'U3'),
  ('E4', 'U2'),
  ('E4', 'U4'),
  ('E5', 'U3')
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
  ('A1', 'E1', 'L1', 'Abertura do WTT 2026 e palestra magna: o futuro do trabalho em TI', 'Sessão de abertura com a direção da FCI seguida de palestra magna sobre transformação das carreiras de tecnologia.', ('2026-04-13T19:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-04-13T21:00'::timestamp at time zone 'America/Sao_Paulo'), 'palestra', 'presencial', '', 400, 2, true, true, 'realizada', 60, 'Dra. Helena Vasques (USP); Eng. Marcos Pilar (Itaú)', true),
  ('A2', 'E1', 'L4', 'Workshop: introdução a containers e Kubernetes', 'Oficina prática no laboratório da FCI. Traga seu notebook — há estações disponíveis.', ('2026-04-14T14:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-04-14T18:00'::timestamp at time zone 'America/Sao_Paulo'), 'workshop', 'presencial', '', 40, 4, true, true, 'realizada', 60, 'Eng. Rodrigo Yamada (Red Hat)', true),
  ('A3', 'E1', 'L8', 'Mesa-redonda internacional: IA responsável (transmissão)', 'Mesa-redonda com convidados internacionais, transmitida ao vivo pelo Teams.', ('2026-04-16T18:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-04-16T20:00'::timestamp at time zone 'America/Sao_Paulo'), 'seminario', 'digital', 'https://teams.microsoft.com/l/meetup-join/fci-wtt-ia-responsavel', null, 2, false, true, 'realizada', 60, 'Prof. Alan Whitfield (Univ. of Edinburgh)', true),
  ('A4', 'E3', 'L2', 'Carreira em segurança da informação: por onde começar', 'Panorama das áreas de segurança ofensiva e defensiva, certificações e primeiros passos para estágio.', ('2026-08-26T19:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-08-26T21:00'::timestamp at time zone 'America/Sao_Paulo'), 'palestra', 'presencial', '', 180, 2, true, true, 'aberta', 60, 'Ana Beatriz Cunha (CISO, Banco Neo)', true),
  ('A5', 'E3', 'L4', 'Oficina: versionamento com Git em times ágeis', 'Oficina prática de fluxo de trabalho com Git, revisão de código e integração contínua.', ('2026-09-02T14:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-09-02T17:00'::timestamp at time zone 'America/Sao_Paulo'), 'oficina', 'presencial', '', 40, 3, true, true, 'aberta', 60, 'Prof. Fábio Lopes', true),
  ('A6', 'E3', 'L8', 'Palestra digital: engenharia de plataformas na prática', 'Sessão totalmente online, sem limite de vagas, transmitida pelo Teams.', ('2026-09-16T19:30'::timestamp at time zone 'America/Sao_Paulo'), ('2026-09-16T21:00'::timestamp at time zone 'America/Sao_Paulo'), 'palestra', 'digital', 'https://teams.microsoft.com/l/meetup-join/fci-cpe-plataformas', null, 1.5, false, true, 'aberta', 60, 'Eng. Priscila Duarte (Nubank)', true),
  ('A7', 'E4', 'L6', 'Hackathon FCI 2026 — maratona de 30 horas', 'Desafios propostos por empresas parceiras. Equipes de 3 a 5 pessoas. Inscrição individual; formação de equipes no local.', ('2026-09-19T09:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-09-20T15:00'::timestamp at time zone 'America/Sao_Paulo'), 'hackathon', 'presencial', '', 120, 30, true, true, 'aberta', 60, 'Bancas: Itaú, Totvs e Serasa', true),
  ('A8', 'E5', 'L3', 'Sessão de apresentação de pesquisa — linha Engenharia de Software', 'Apresentações de mestrandos e doutorandos com arguição de banca. Registro válido como APO.', ('2026-09-09T14:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-09-09T18:00'::timestamp at time zone 'America/Sao_Paulo'), 'seminario', 'presencial', '', 55, 4, false, true, 'aberta', 60, 'Programa de Pós-Graduação em Computação Aplicada', true),
  ('A9', 'E2', 'L1', 'Abertura da STI 2026', 'Cerimônia de abertura com a direção da FCI e apresentação da programação da semana.', ('2026-10-05T19:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-10-05T20:30'::timestamp at time zone 'America/Sao_Paulo'), 'palestra', 'presencial', '', 420, 1.5, true, true, 'aberta', 60, 'Profa. Daniela Ferreira (Diretora da FCI)', true),
  ('A10', 'E2', 'L2', 'Painel: mercado de dados e IA generativa nas empresas', 'Painel com profissionais de grandes empresas discutindo adoção de IA generativa.', ('2026-10-06T19:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-10-06T21:00'::timestamp at time zone 'America/Sao_Paulo'), 'palestra', 'hibrido', 'https://teams.microsoft.com/l/meetup-join/fci-sti-painel-ia', 180, 2, true, true, 'aberta', 60, 'Convidados de Itaú, Serasa e Totvs', true),
  ('A11', 'E2', 'L4', 'Workshop: desenvolvimento de APIs seguras', 'Oficina prática em laboratório com foco em autenticação, autorização e proteção de APIs.', ('2026-10-07T14:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-10-07T18:00'::timestamp at time zone 'America/Sao_Paulo'), 'workshop', 'presencial', '', 40, 4, true, true, 'aberta', 60, 'Prof. Thomaz Aquino', true),
  ('A12', 'E2', 'L3', 'Curso rápido: fundamentos de computação quântica', 'Curso introdutório em quatro encontros compactados em uma tarde.', ('2026-10-08T13:30'::timestamp at time zone 'America/Sao_Paulo'), ('2026-10-08T18:30'::timestamp at time zone 'America/Sao_Paulo'), 'curso', 'presencial', '', 55, 5, true, true, 'aberta', 60, 'Dra. Sofia Almeida (IBM Research)', true),
  ('A13', 'E2', 'L6', 'Mostra de projetos de extensão e encerramento', 'Exposição dos projetos desenvolvidos no semestre e encerramento da STI 2026.', ('2026-10-09T18:00'::timestamp at time zone 'America/Sao_Paulo'), ('2026-10-09T21:00'::timestamp at time zone 'America/Sao_Paulo'), 'seminario', 'presencial', '', 250, 3, false, true, 'aberta', 60, 'Profa. Cássia Moreira', true)
) as v(legacy_id, evento_legacy, local_legacy, titulo, descricao, ini, fim, categoria, modalidade, link, vagas,
       carga, fila, cancela, status, liberar, convidados, exige)
join public.evento e on e.legacy_id = v.evento_legacy
join public.local  l on l.legacy_id = v.local_legacy
on conflict (legacy_id) do nothing;

commit;
