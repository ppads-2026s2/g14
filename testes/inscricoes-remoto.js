/* Verifica a camada de inscrições no Supabase com um cliente simulado
   (a decisão de vaga/fila em si é testada no banco: supabase/migrations/20261025_inscricoes.sql).
   node testes/_ambiente-node.js testes/inscricoes-remoto.js */
load('testes/_carregar.js');
carregarDominio();
load('js/infra/sincronizacao-escritas.js');
load('js/infra/sincronizacao.js');
load('js/infra/inscricoes-remoto.js');
globalThis.localStorage = { getItem: () => null, setItem: () => {} };

let ok = 0, falhas = 0;
function t(nome, condicao, detalhe) {
  if (condicao) { ok++; console.log('  ✓ ' + nome); }
  else { falhas++; console.log('  ✗ ' + nome + (detalhe ? ' → ' + detalhe : '')); }
}

const payload = {
  usuario: [
    { id: 'uu5', legacy_id: 'U5', nome: 'Isadora', email: 'i@x', perfil: 'aluno' },
    { id: 'uu6', legacy_id: 'U6', nome: 'Lucas', email: 'l@x', perfil: 'aluno' },
    { id: 'uu2', legacy_id: 'U2', auth_user_id: 'auth-u2', nome: 'Cássia', email: 'c@x', perfil: 'professor' }
  ],
  local: [{ id: 'ul1', legacy_id: 'L1', nome: 'Aud', capacidade: 10, ativo: true, tipo: 'fisico' }],
  bloqueio_local: [],
  evento: [{ id: 'ue1', legacy_id: 'E1', titulo: 'Ev', data_inicio: '2026-10-05T03:00:00Z', data_fim: '2026-10-09T03:00:00Z', responsavel_id: 'uu2', modalidade: 'presencial', status: 'publicado' }],
  atividade: [{ id: 'ua1', legacy_id: 'A1', evento_id: 'ue1', local_id: 'ul1', titulo: 'Abertura',
    data_inicio: '2026-10-05T19:00', data_fim: '2026-10-05T20:30', categoria: 'palestra', modalidade: 'presencial', vagas: 1,
    fila_habilitada: true, status: 'aberta' }],
  evento_organizador: [],
  inscricao: [
    { id: 'ui1', legacy_id: null, atividade_id: 'ua1', usuario_id: 'uu5', status: 'confirmada', posicao: null,
      codigo_checkin: 'FCI-AAAA-BBBB', criada_em: '2026-10-01T12:00:00Z', reconfirmacao_pendente: false },
    { id: 'ui2', legacy_id: 'I9', atividade_id: 'ua1', usuario_id: 'uu6', status: 'espera', posicao: 1,
      codigo_checkin: 'FCI-CCCC-DDDD', criada_em: '2026-10-01T13:00:00Z', reconfirmacao_pendente: true },
    { id: 'ui3', atividade_id: 'desconhecida', usuario_id: 'uu6', status: 'confirmada', codigo_checkin: 'X' }
  ]
};

const estado = DB.mapearSupabaseParaLocal(payload);
const a = estado.inscricoes.find(i => i.bancoId === 'ui1');
const b = estado.inscricoes.find(i => i.bancoId === 'ui2');
t('mapeia inscrições para os IDs do app', estado.inscricoes.length === 2 && a.atividadeId === 'A1' && a.usuarioId === 'U5');
t('sem legacy_id, o id é o UUID; com legacy_id, usa o legado', a.id === 'ui1' && b.id === 'I9');
t('preserva fila, posição, código e reconfirmação', b.status === 'espera' && b.posicao === 1 && b.codigoCheckin === 'FCI-CCCC-DDDD' && b.reconfirmacaoPendente === true);
t('ignora inscrição que aponta para atividade desconhecida', !estado.inscricoes.some(i => i.bancoId === 'ui3'));
t('as consultas existentes enxergam as inscrições mapeadas',
  (() => { Object.assign(DB.state(), estado); DB.state().presencas.length = 0; DB.state().avisos.length = 0; return DB.vagasRestantes(DB.atividade('A1')) === 0 && DB.naFila('A1').length === 1; })());

/* cliente Supabase simulado */
const chamadas = [];
const recusaPermissao = { ok: false, rn: 'PERM', msg: 'Operação não autorizada.' };
let respostaRpc = null, erroRpc = null, linhasBanco = payload.inscricao;
globalThis.supabaseClient = {
  rpc: async (nome, args) => { chamadas.push([nome, args]); return { data: respostaRpc, error: erroRpc }; },
  auth: { getUser: async () => ({ data: { user: { id: 'auth-u2' } } }) },
  from: tabela => ({ select: () => ({
    eq: async () => ({ data: linhasBanco, error: null }),
    then: resolve => Promise.resolve({ data: tabela === 'inscricao' ? linhasBanco : payload[tabela] }).then(resolve)
  }) })
};

(async () => {
  linhasBanco = payload.inscricao.map(i => Object.assign({}, i, { reconfirmacao_pendente: false }));
  await DB.sincronizarSupabase();
  respostaRpc = { ok: false, rn: 'RN06', msg: 'Você já possui uma inscrição ativa nesta atividade.' };
  DB.state().sessaoId = 'U5';
  let r = await DB.inscreverRemoto('A1', 'U5');
  t('inscrever usa a sessão e omite p_ator', !Object.hasOwn(chamadas[0][1], 'p_ator'), JSON.stringify(chamadas[0]));
  t('inscrever chama a função do banco com UUIDs', chamadas[0][0] === 'inscrever' && chamadas[0][1].p_atividade === 'ua1' && chamadas[0][1].p_usuario === 'uu5', JSON.stringify(chamadas[0]));
  t('recusa do banco (duplicidade) chega à tela e não gera aviso', !r.ok && r.rn === 'RN06' && DB.state().avisos.length === 0);

  const avisosAntes = DB.state().avisos.length;
  respostaRpc = recusaPermissao;
  let n0 = chamadas.length;
  r = await DB.inscreverRemoto('A1', 'U6');
  t('inscrição de outra pessoa propaga a recusa da RPC', !r.ok && r.rn === 'PERM' && chamadas.length === n0 + 1);
  DB.state().sessaoId = null;
  respostaRpc = null;
  erroRpc = { code: '42501', message: 'permission denied' };
  r = await DB.inscreverRemoto('A1', 'U6');
  t('sem sessão, negação de EXECUTE chega como PERM', !r.ok && r.rn === 'PERM' && chamadas.length === n0 + 2);
  t('inscrições recusadas não geram avisos', DB.state().avisos.length === avisosAntes);
  erroRpc = null;
  respostaRpc = { ok: true, tipo: 'espera', inscricao_id: 'ui2', posicao: 1, msg: 'Entrada na fila confirmada.' };
  DB.state().sessaoId = 'U6';
  r = await DB.inscreverRemoto('A1', 'U6');
  t('fila: devolve tipo e posição do banco', r.ok && r.tipo === 'espera' && r.posicao === 1);
  t('fila: avisa o aluno', DB.state().avisos.length === avisosAntes + 1 && DB.state().avisos[0].tipo === 'fila' && DB.state().avisos[0].usuarioId === 'U6');

  // cancelamento com promoção
  linhasBanco = [
    Object.assign({}, payload.inscricao[0], { status: 'cancelada', posicao: null }),
    Object.assign({}, payload.inscricao[1], { status: 'confirmada', posicao: null, promovida_em: '2026-10-02T10:00:00Z', reconfirmacao_pendente: false })
  ];
  respostaRpc = recusaPermissao;
  n0 = chamadas.length;
  r = await DB.cancelarRemoto('ui1', 'participante');      // ui1 é da Isadora; sessão é do Lucas
  t('cancelamento de inscrição alheia propaga a recusa da RPC', !r.ok && r.rn === 'PERM' && chamadas.length === n0 + 1);
  r = await DB.promoverRemoto('I9');
  t('promoção por aluno propaga a recusa da RPC', !r.ok && r.rn === 'PERM' && chamadas.length === n0 + 2);
  t('cancelamento e promoção recusados não geram avisos', DB.state().avisos.length === avisosAntes + 1);
  respostaRpc = { ok: true, msg: 'Inscrição cancelada.', promovido_id: 'ui2', promovido_usuario_id: 'uu6' };
  DB.state().sessaoId = 'U5';
  r = await DB.cancelarRemoto('ui1', 'participante');
  t('cancelar envia a origem e o UUID', chamadas.at(-1)[0] === 'cancelar_inscricao' && chamadas.at(-1)[1].p_inscricao === 'ui1' && chamadas.at(-1)[1].p_origem === 'participante');
  t('cancelar devolve o promovido', r.ok && r.promovido && r.promovido.usuarioId === 'U6' && r.promovido.status === 'confirmada');
  t('promovido recebe aviso de alta prioridade', DB.state().avisos.some(v => v.usuarioId === 'U6' && v.tipo === 'promocao' && v.prioridade === 'alta'));
  t('estado local foi relido do banco', DB.inscricoesDaAtividade('A1').filter(i => i.status === 'confirmada').length === 1 && DB.naFila('A1').length === 0);

  // presença registrada bloqueia antes de chamar o banco
  DB.state().presencas.push({ id: 'P1', atividadeId: 'A1', usuarioId: 'U6', horario: '2026-10-05T19:00', validada: true, metodo: 'nfc' });
  const n = chamadas.length;
  r = await DB.cancelarRemoto('I9', 'participante');
  t('com presença registrada, não chama o banco', !r.ok && chamadas.length === n);

  // reconfirmação pendente criada localmente vai para o banco
  await DB.aguardarPersistencia();
  DB.state().presencas.length = 0;
  const alvo = DB.state().inscricoes.find(i => i.bancoId === 'ui2');
  alvo.reconfirmacaoPendente = true;
  respostaRpc = 0;
  const erro = await DB.agendarGravacaoSupabase().then(() => null, falha => falha);
  t('RPC com zero linhas mantém a reconfirmação pendente', /não confirmou/.test(erro?.message));
  respostaRpc = 1;
  await DB.agendarGravacaoSupabase();
  t('reconfirmação marcada localmente é reenviada ao banco', chamadas.filter(c =>
    c[0] === 'marcar_reconfirmacao' && c[1].p_inscricoes.includes('ui2')).length === 2);

  console.log('\n' + ok + ' aprovados, ' + falhas + ' falhas');
  process.exitCode = falhas ? 1 : 0;
})();
