/* QR Code e presença remota usando os mesmos mapas de ID da sincronização. */
load('testes/_carregar.js');
carregarDominio();
load('js/infra/sincronizacao-escritas.js');
load('js/infra/sincronizacao.js');
load('js/infra/inscricoes-remoto.js');
load('js/infra/presencas-remoto.js');

globalThis.localStorage = { getItem: () => null, setItem() {} };
const tabelas = {
  usuario: [{ id: 'uuid-u1', legacy_id: 'U1', perfil: 'professor', auth_user_id: 'auth-u1' }],
  local: [{ id: 'uuid-l1', legacy_id: 'L1', tipo: 'fisico' }],
  evento: [{ id: 'uuid-e1', legacy_id: 'E1', responsavel_id: 'uuid-u1' }],
  atividade: [{ id: 'uuid-a1', legacy_id: 'A1', evento_id: 'uuid-e1', local_id: 'uuid-l1' }],
  presenca: [{ id: 'uuid-p1', atividade_id: 'uuid-a1', usuario_id: 'uuid-u1',
    metodo: 'qr', horario: '2026-11-22T19:00:00-03:00', validada: false }]
};
let autenticado = true;
let chamadas = [];
let aprovacoes = 0;
function verificar(nome, passou) {
  if (!passou) throw new Error(nome);
  aprovacoes++;
}

globalThis.supabaseClient = {
  auth: { getUser: async () => ({ data: { user: autenticado ? { id: 'auth-u1' } : null } }) },
  from: tabela => ({ select: () => {
    const resposta = { data: tabelas[tabela] || [] };
    return { then: resolve => Promise.resolve(resposta).then(resolve), order: async () => resposta };
  } }),
  rpc: async (nome, opcoes) => {
    chamadas.push([nome, opcoes]);
    if (nome === 'validar_presenca_remota') tabelas.presenca[0].validada = true;
    return { data: { ok: true } };
  }
};

(async () => {
  await DB.sincronizarSupabase();
  const qr = await DB.checkinRemoto('A1', 'FCI-ABCD-1234', 'qr');
  verificar('QR encaminha identificador, método e UUID da atividade', qr.ok &&
    chamadas[0][0] === 'registrar_presenca_inscrito' && chamadas[0][1].p_atividade === 'uuid-a1' &&
    chamadas[0][1].p_identificador === 'FCI-ABCD-1234' && chamadas[0][1].p_metodo === 'qr');
  const presenca = DB.state().presencas[0];
  verificar('presença do Supabase é vinculada aos IDs locais', presenca.atividadeId === 'A1' && presenca.usuarioId === 'U1');
  verificar('validação remota atualiza a presença local',
    (await DB.validarPresencaRemota(presenca.id)).ok && DB.state().presencas[0].validada);
  autenticado = false;
  await DB.recarregarPresencas();
  verificar('sem sessão, a lista de presenças é limpa', DB.state().presencas.length === 0);
  console.log(aprovacoes + ' aprovados, 0 falhas');
})().catch(erro => {
  console.error('✗ ' + erro.message);
  console.log(aprovacoes + ' aprovados, 1 falha');
  process.exitCode = 1;
});
