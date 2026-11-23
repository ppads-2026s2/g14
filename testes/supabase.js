/* Verifica o mapeamento entre o esquema Supabase e o estado legado do app.
   node testes/_ambiente-node.js testes/supabase.js */
load('testes/_carregar.js');
carregarDominio();
load('js/infra/sincronizacao.js');
load('js/infra/inscricoes-remoto.js');
load('js/ui/ui.js');

let ok = 0, falhas = 0;
function t(nome, condicao, detalhe) {
  if (condicao) { ok++; console.log('  ✓ ' + nome); }
  else { falhas++; console.log('  ✗ ' + nome + (detalhe ? ' → ' + detalhe : '')); }
}

const mapper = DB.mapearSupabaseParaLocal;
t('o adaptador expõe o mapeamento Supabase → estado local', typeof mapper === 'function');

if (typeof mapper === 'function') {
  const payload = {
    usuario: [
      { id: 'uuid-u2', legacy_id: 'U2', identificacao_institucional: null, nome: 'Cássia Moreira', email: 'cassia@example.test', perfil: 'professor', cargo: 'Coordenação', unidade: 'FCI', cracha: '04B2C3D4', stricto: false },
      { id: 'uuid-u3', legacy_id: 'U3', identificacao_institucional: null, nome: 'Elisângela Souza', email: 'elisangela@example.test', perfil: 'organizador', cargo: 'Apoio', unidade: 'FCI', cracha: '04C3D4E5', stricto: false }
    ],
    local: [
      { id: 'uuid-l1', legacy_id: 'L1', nome: 'Auditório', capacidade: 400, recursos: 'Projetor', ativo: true, tipo: 'fisico', predio: 'Prédio 19', edificio: 'Ed. Ashbel Green Simonton', sala: 'Térreo' },
      { id: 'uuid-l8', legacy_id: 'L8', nome: 'Microsoft Teams — FCI', capacidade: null, recursos: 'Sala virtual', ativo: true, tipo: 'digital', predio: '—', edificio: '', sala: '—' }
    ],
    bloqueio_local: [
      { id: 'uuid-b1', legacy_id: 'B1', local_id: 'uuid-l1', data_inicio: '2026-09-14T08:00', data_fim: '2026-09-16T22:00', motivo: 'Manutenção' }
    ],
    evento: [
      { id: 'uuid-e2', legacy_id: 'E2', titulo: 'Semana de Tecnologia', descricao: '', data_inicio: '2026-10-05T03:00:00.000Z', data_fim: '2026-10-09T03:00:00.000Z', responsavel_id: 'uuid-u2', sigla: 'STI', modalidade: 'hibrido', status: 'publicado', publico: 'Toda a universidade', cor: '#a8141f', voluntariado_habilitado: true }
    ],
    atividade: [
      { id: 'uuid-a9', legacy_id: 'A9', evento_id: 'uuid-e2', local_id: 'uuid-l1', titulo: 'Abertura', descricao: '', data_inicio: '2026-10-05T19:00', data_fim: '2026-10-05T20:30', categoria: 'palestra', modalidade: 'presencial', link: '', vagas: 420, carga_horaria: 1.5, fila_habilitada: true, permite_cancelamento: true, status: 'aberta', liberar_link_min: 60, convidados: '', exige_presenca_para_certificado: true }
    ],
    evento_organizador: [
      { evento_id: 'uuid-e2', usuario_id: 'uuid-u2' },
      { evento_id: 'uuid-e2', usuario_id: 'uuid-u3' }
    ]
  };

  const estado = mapper(payload);
  const evento = estado.eventos && estado.eventos.find(e => e.id === 'E2');
  const atividade = estado.atividades && estado.atividades.find(a => a.id === 'A9');
  const local = estado.locais && estado.locais.find(l => l.id === 'L1');
  const teams = estado.locais && estado.locais.find(l => l.id === 'L8');
  t('mapeia legacy_id para os IDs usados pelo app', !!evento && !!atividade && !!local);
  t('mapeia responsáveis e organizadores pelo relacionamento', !!evento && evento.organizadorId === 'U2' && JSON.stringify(evento.organizadores) === '["U2","U3"]');
  t('normaliza timestamp do período do evento para datas de calendário', !!evento && evento.dataInicio === '2026-10-05' && evento.dataFim === '2026-10-09');
  t('mapeia horários, evento e local da atividade', !!atividade && atividade.eventoId === 'E2' && atividade.localId === 'L1' && atividade.inicio === '2026-10-05T19:00' && atividade.fim === '2026-10-05T20:30');
  t('anexa bloqueios ao local correto', !!local && local.bloqueios.length === 1 && local.bloqueios[0].id === 'B1');
  t('preserva o local digital sem capacidade física', !!teams && teams.tipo === 'digital' && teams.capacidade === null);

  const linhas = DB.mapearEstadoParaSupabase(estado);
  t('prepara gravação para as seis tabelas existentes',
    JSON.stringify(Object.keys(linhas).sort()) === JSON.stringify(['atividade', 'bloqueio_local', 'evento', 'evento_organizador', 'local', 'usuario'].sort()));
  t('grava horário da atividade como instante, preservando o horário local do formulário',
    linhas.atividade[0].data_inicio === new Date('2026-10-05T19:00').toISOString() &&
    linhas.atividade[0].data_fim === new Date('2026-10-05T20:30').toISOString(),
    JSON.stringify(linhas.atividade[0]));
  t('grava bloqueio com fuso explícito sem deslocar o horário local',
    linhas.bloqueio_local[0].data_inicio === new Date('2026-09-14T08:00').toISOString() &&
    linhas.bloqueio_local[0].data_fim === new Date('2026-09-16T22:00').toISOString(),
    JSON.stringify(linhas.bloqueio_local[0]));
  t('grava o início à meia-noite e o fim inclusivo no último milissegundo local',
    linhas.evento[0].data_inicio === new Date('2026-10-05T00:00').toISOString() &&
    linhas.evento[0].data_fim === new Date('2026-10-09T23:59:59.999').toISOString(),
    JSON.stringify(linhas.evento[0]));
  const eventoUmDia = mapper(Object.assign({}, payload, { evento: [Object.assign({}, payload.evento[0], {
    data_inicio: '2026-10-10T03:00:00.000Z', data_fim: '2026-10-10T03:00:00.000Z'
  })], evento_organizador: payload.evento_organizador.map(r => Object.assign({}, r, { evento_id: 'uuid-e2' })) }));
  const linhaEventoUmDia = DB.mapearEstadoParaSupabase(eventoUmDia).evento[0];
  t('evento de um dia gera intervalo válido para chk_evento_periodo',
    eventoUmDia.eventos[0].dataInicio === eventoUmDia.eventos[0].dataFim &&
    new Date(linhaEventoUmDia.data_fim) > new Date(linhaEventoUmDia.data_inicio));
  t('grava relacionamentos evento-organizador com IDs UUID do Supabase',
    linhas.evento_organizador.length === 2 && linhas.evento_organizador.every(r =>
      r.evento_id === 'uuid-e2' && ['uuid-u2', 'uuid-u3'].includes(r.usuario_id)));
}

t('converte timestamp de evento para valor aceito por input type=date',
  UI.paraInputData && UI.paraInputData('2026-10-10T17:00:00+00:00') === '2026-10-10');
t('exibe a data calendário do evento sem deslocamento por fuso horário',
  UI.dataCalendario && UI.dataCalendario('2026-10-05T03:00:00.000Z') === '05 out 2026');
t('preserva o instante ao preparar timestamp para input datetime-local',
  new Date(UI.paraInput('2026-10-10T17:00:00.000Z')).toISOString() === '2026-10-10T17:00:00.000Z');
t('preserva data e hora locais em instante UTC anterior à meia-noite local',
  UI.paraInput('2026-10-10T01:00:00.000Z') === '2026-10-09T22:00' &&
  UI.deInputDataHora(UI.paraInput('2026-10-10T01:00:00.000Z')) === '2026-10-10T01:00:00.000Z');
t('converte datetime-local de volta para timestamp UTC sem deslocar o instante',
  UI.deInputDataHora && UI.deInputDataHora(UI.paraInput('2026-10-10T17:00:00.000Z')) === '2026-10-10T17:00:00.000Z');

let snapshotPersistido = null;
globalThis.localStorage = {
  getItem: () => null,
  setItem: (_chave, valor) => { snapshotPersistido = valor; }
};
DB.load();
DB.save();
const snapshotLocal = JSON.parse(snapshotPersistido);
t('localStorage mantém as entidades ainda fora do Supabase', Array.isArray(snapshotLocal.presencas));
t('inscrições vivem no Supabase e não vão para o localStorage', snapshotLocal.inscricoes === undefined);
t('localStorage deixa de persistir as seis entidades sincronizadas', !['usuarios', 'locais', 'eventos', 'atividades'].some(k => k in snapshotLocal));

t('formata data sem fuso como data local, sem voltar um dia', DB.fmtData('2026-10-10') === '10 out 2026', DB.fmtData('2026-10-10'));
const estadoAviso = DB.state();
const eventosAntesAviso = estadoAviso.eventos, atividadesAntesAviso = estadoAviso.atividades;
estadoAviso.eventos = [{ id: 'E_DATA', titulo: 'Evento de teste', dataInicio: '2026-10-10', dataFim: '2026-10-10' }];
estadoAviso.atividades = [];
const avisosPeriodo = DB.avisosAgendamento({ eventoId: 'E_DATA', titulo: 'Atividade teste', inicio: '2026-10-10T09:00', fim: '2026-10-10T10:00' });
t('validação do período aceita atividade no dia do evento e não mostra NaN',
  !avisosPeriodo.some(a => a.tipo === 'periodo' || /NaN|undefined/.test(a.msg || '')), JSON.stringify(avisosPeriodo));
estadoAviso.eventos = eventosAntesAviso;
estadoAviso.atividades = atividadesAntesAviso;

const eventoNovo = DB.salvarEvento({ id: undefined, titulo: 'Evento temporário de teste', dataInicio: '2026-10-01', dataFim: '2026-10-01' });
const atividadeNova = DB.salvarAtividade({ id: undefined, titulo: 'Atividade temporária de teste', eventoId: eventoNovo.id,
  localId: 'L1', inicio: '2026-10-01T10:00', fim: '2026-10-01T11:00', modalidade: 'presencial' }).atividade;
t('criação de evento sempre gera ID local mesmo quando o formulário envia id undefined', !!eventoNovo.id);
t('criação de atividade sempre gera ID local mesmo quando o formulário envia id undefined', !!atividadeNova.id);

// Regressão: registros antigos podem não ter legacy_id. A comparação de mudanças
// pode ignorar id, mas a base usada para exclusão precisa manter o UUID do banco.
const tabelasFake = {
  usuario: [{ id: 'uuid-u1', legacy_id: 'U1', identificacao_institucional: null, nome: 'Teste', email: 'teste@example.test', perfil: 'professor', cargo: null, unidade: null, cracha: null, stricto: false }],
  local: [{ id: 'uuid-l1', legacy_id: 'L1', nome: 'Sala', capacidade: 40, tipo: 'fisico', ativo: true }],
  bloqueio_local: [],
  evento: [{ id: 'uuid-e1', legacy_id: 'E1', titulo: 'Evento', responsavel_id: 'uuid-u1', data_inicio: '2026-10-01', data_fim: '2026-10-02', modalidade: 'presencial', status: 'publicado' }],
  atividade: [{ id: 'uuid-a1', legacy_id: null, evento_id: 'uuid-e1', local_id: 'uuid-l1', titulo: 'Atividade antiga', data_inicio: '2026-10-01T10:00', data_fim: '2026-10-01T11:00', categoria: 'palestra', modalidade: 'presencial', vagas: 40, carga_horaria: 1, status: 'aberta' }],
  evento_organizador: []
};
const exclusoesFake = [];
const gravacoesFake = [];
let erroFake = null;
globalThis.supabaseClient = {
  from: tabela => {
    const consulta = { modo: 'select', linhas: null, filtros: [] };
    const executar = () => {
      if (consulta.modo === 'select') return { data: tabelasFake[tabela] || [], error: null };
      if (erroFake && erroFake.tabela === tabela && erroFake.modo === consulta.modo)
        return { data: null, error: erroFake.error };
      if (consulta.modo === 'delete') {
        exclusoesFake.push({ tabela, filtros: consulta.filtros.slice() });
        tabelasFake[tabela] = (tabelasFake[tabela] || []).filter(r => !consulta.filtros.every(([coluna, valor]) => r[coluna] === valor));
        return { data: null, error: null };
      }
      gravacoesFake.push({ tabela, modo: consulta.modo, filtros: consulta.filtros.slice(), linhas: consulta.linhas });
      if (consulta.modo === 'update') {
        const atualizadas = [];
        (tabelasFake[tabela] || []).forEach(r => {
          if (consulta.filtros.every(([coluna, valor]) => r[coluna] === valor)) {
            Object.assign(r, consulta.linhas);
            atualizadas.push({ id: r.id, legacy_id: r.legacy_id });
          }
        });
        return { data: atualizadas, error: null };
      }
      if (consulta.modo === 'upsert') {
        const rows = tabelasFake[tabela] || (tabelasFake[tabela] = []);
        const salvas = (consulta.linhas || []).map(r => {
          let atual = r.legacy_id ? rows.find(x => x.legacy_id === r.legacy_id) : null;
          if (atual) Object.assign(atual, r);
          else { atual = Object.assign({ id: 'uuid-' + tabela + '-' + r.legacy_id }, r); rows.push(atual); }
          return { id: atual.id, legacy_id: atual.legacy_id };
        });
        return { data: salvas, error: null };
      }
      if (consulta.modo === 'insert') {
        const rows = tabelasFake[tabela] || (tabelasFake[tabela] = []);
        (consulta.linhas || []).forEach(r => rows.push(Object.assign({}, r)));
      }
      return { data: null, error: null };
    };
    consulta.select = () => consulta;
    consulta.upsert = linhas => { consulta.modo = 'upsert'; consulta.linhas = linhas; return consulta; };
    consulta.update = linhas => { consulta.modo = 'update'; consulta.linhas = linhas; return consulta; };
    consulta.insert = linhas => { consulta.modo = 'insert'; consulta.linhas = linhas; return consulta; };
    consulta.delete = () => { consulta.modo = 'delete'; return consulta; };
    consulta.eq = (coluna, valor) => { consulta.filtros.push([coluna, valor]); return consulta; };
    consulta.then = (resolve, reject) => Promise.resolve().then(executar).then(resolve, reject);
    return consulta;
  }
};
const stateOriginal = DB.state, saveOriginal = DB.save;
const stateTeste = {
  usuarios: [{ id: 'U2', nome: 'Usuário local legado', email: 'local@example.test', perfil: 'aluno' }],
  locais: [], eventos: [], atividades: [], log: []
};
DB.state = () => stateTeste;
DB.save = () => {};
DB.temEstadoLegado = () => true;
DB.sincronizarSupabase().then(async () => {
  t('Supabase vence e dados legados locais não são importados', gravacoesFake.length === 0, JSON.stringify(gravacoesFake));
  stateTeste.atividades = [];
  await DB.agendarGravacaoSupabase();
  const exclusaoAntiga = exclusoesFake.find(x => x.tabela === 'atividade');
  t('exclui atividade antiga pelo UUID quando legacy_id é nulo', !!exclusaoAntiga && exclusaoAntiga.filtros.some(([coluna, valor]) => coluna === 'id' && valor === 'uuid-a1'), JSON.stringify(exclusoesFake));
  await DB.agendarGravacaoSupabase();
  t('atualiza a base remota após excluir e não repete a exclusão', exclusoesFake.filter(x => x.tabela === 'atividade').length === 1);

  const usuarioRemoto = stateTeste.usuarios.find(u => u.id === 'U1' || u.legacy_id === 'U1');
  if (usuarioRemoto) {
    const gravacoesAntes = gravacoesFake.length, exclusoesAntes = exclusoesFake.length;
    usuarioRemoto.nome = 'Nome local que não deve sobrescrever o banco';
    await DB.agendarGravacaoSupabase();
    t('não tenta gravar nem excluir usuário já existente no Supabase (evita 401 de RLS)',
      gravacoesFake.length === gravacoesAntes && exclusoesFake.length === exclusoesAntes &&
      tabelasFake.usuario.find(u => u.legacy_id === 'U1').nome === 'Teste');
  }

  tabelasFake.usuario.push({ id: 'uuid-u-sem-legado', legacy_id: null, identificacao_institucional: 'RA-TESTE', nome: 'Nome original', email: 'ra@example.test', perfil: 'aluno', cargo: null, unidade: null, cracha: null, stricto: null });
  await DB.sincronizarSupabase();
  const usuarioTeste = stateTeste.usuarios.find(u => u.id === 'uuid-u-sem-legado');
  const gravacoesUsuarioAntes = gravacoesFake.filter(g => g.tabela === 'usuario').length;
  await DB.agendarGravacaoSupabase();
  t('não tenta reinserir usuário sem legacy_id quando os dados não mudaram',
    gravacoesFake.filter(g => g.tabela === 'usuario').length === gravacoesUsuarioAntes);
  usuarioTeste.nome = 'Nome alterado';
  await DB.agendarGravacaoSupabase();
  const atualizacaoUsuario = gravacoesFake.find(g => g.tabela === 'usuario' && g.modo === 'update');
  t('atualiza usuário sem legacy_id pelo UUID existente sem tentar inserir duplicado',
    tabelasFake.usuario.find(u => u.id === 'uuid-u-sem-legado').nome === 'Nome alterado' &&
    !!atualizacaoUsuario && atualizacaoUsuario.filtros.some(([coluna, valor]) => coluna === 'id' && valor === 'uuid-u-sem-legado'));

  const usuarioNovo = { id: 'U_NOVO', nome: 'Pessoa teste', email: 'pessoa@example.test', perfil: 'organizador' };
  const localNovo = { id: 'L_NOVO', nome: 'Sala teste', tipo: 'fisico', capacidade: 30, ativo: true,
    bloqueios: [{ id: 'B_NOVO', inicio: '2026-11-01T08:00', fim: '2026-11-01T09:00', motivo: 'Teste' }] };
  const eventoNovo = { id: 'E_NOVO', titulo: 'Evento teste', sigla: 'ET', modalidade: 'presencial', status: 'publicado',
    dataInicio: '2026-11-01', dataFim: '2026-11-02', organizadorId: usuarioNovo.id, organizadores: [usuarioNovo.id] };
  const atividadeNova = { id: 'A_NOVA', eventoId: eventoNovo.id, localId: localNovo.id, titulo: 'Atividade teste',
    inicio: '2026-11-01T10:00', fim: '2026-11-01T11:00', categoria: 'palestra', modalidade: 'presencial',
    vagas: 20, cargaHoraria: 1, status: 'aberta' };
  stateTeste.usuarios.push(usuarioNovo);
  stateTeste.locais.push(localNovo);
  stateTeste.eventos.push(eventoNovo);
  stateTeste.atividades.push(atividadeNova);
  await DB.agendarGravacaoSupabase();
  const novasTabelas = ['usuario', 'local', 'evento', 'atividade', 'bloqueio_local', 'evento_organizador'];
  t('persiste novos registros nas seis tabelas existentes', novasTabelas.every(tabela =>
    gravacoesFake.some(g => g.tabela === tabela && ['upsert', 'insert'].includes(g.modo))), JSON.stringify(gravacoesFake.map(g => [g.tabela, g.modo])));
  const linhaEventoNova = tabelasFake.evento.find(r => r.legacy_id === 'E_NOVO');
  const linhaUsuarioNova = tabelasFake.usuario.find(r => r.legacy_id === 'U_NOVO');
  const linhaAtividadeNova = tabelasFake.atividade.find(r => r.legacy_id === 'A_NOVA');
  const linhaBloqueioNovo = tabelasFake.bloqueio_local.find(r => r.legacy_id === 'B_NOVO');
  const relacaoNova = tabelasFake.evento_organizador.find(r => r.evento_id === linhaEventoNova.id && r.usuario_id === linhaUsuarioNova.id);
  t('grava primeiro os pais e resolve todas as chaves estrangeiras novas',
    !!relacaoNova && linhaEventoNova.responsavel_id === linhaUsuarioNova.id &&
    linhaAtividadeNova.evento_id === linhaEventoNova.id && linhaAtividadeNova.local_id === 'uuid-local-L_NOVO' &&
    linhaBloqueioNovo.local_id === 'uuid-local-L_NOVO');

  // RLS: as tabelas tinham SELECT/INSERT, mas não UPDATE/DELETE. O upsert de uma
  // linha existente cai no caminho de UPDATE e o banco recusa a gravação.
  const localEditado = stateTeste.locais.find(l => l.id === 'L1');
  const nomeOriginal = localEditado.nome;
  localEditado.nome = 'Sala renomeada';
  erroFake = { tabela: 'local', modo: 'upsert', error: { code: '42501', message: 'new row violates row-level security policy (USING expression) for table "local"' } };
  let mensagemRls = '';
  try { await DB.agendarGravacaoSupabase(); } catch (e) { mensagemRls = e.message; }
  erroFake = null;
  localEditado.nome = nomeOriginal;
  t('erro de RLS na edição aponta a migração de políticas de escrita',
    /20261122_politicas_escrita\.sql/.test(mensagemRls) && /local/.test(mensagemRls), mensagemRls);
}).catch(e => {
  t('exclui atividade antiga pelo UUID quando legacy_id é nulo', false, e.message);
}).finally(() => {
  DB.state = stateOriginal;
  DB.save = saveOriginal;
  console.log('\n' + ok + ' aprovações, ' + falhas + ' falhas');
  process.exitCode = falhas ? 1 : 0;
});
