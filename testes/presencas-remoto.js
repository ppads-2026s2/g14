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
const chamadas = [];
let recusarAvulso = false;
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
    if (nome === 'registrar_presenca_inscrito') {
      if (opcoes.p_identificador === 'SEM-REDE') throw new Error('Conexão indisponível');
      if (opcoes.p_identificador === 'OUTRO-USUARIO') return { data: { ok: false, msg: 'Sem autorização' } };
      if (chamadas.filter(([n, p]) => n === nome && p.p_identificador === opcoes.p_identificador).length > 1) {
        return { data: { ok: false, msg: 'Presença já registrada' } };
      }
      return { data: { ok: true, presenca_id: 'uuid-p1' } };
    }
    if (nome === 'registrar_presenca_avulso') {
      if (recusarAvulso) return { data: { ok: false, msg: 'Sem permissão na atividade' }, error: null };
      tabelas.presenca.push({ id: 'uuid-avulso', atividade_id: opcoes.p_atividade, usuario_id: null,
        inscricao_id: null, metodo: 'avulso', nome_avulso: opcoes.p_nome, email_avulso: opcoes.p_email,
        ra_avulso: opcoes.p_ra, horario: '2026-11-22T19:00:00-03:00', validada: true });
    }
    if (nome === 'validar_presenca_remota') tabelas.presenca[0].validada = true;
    return { data: { ok: true } };
  }
};

(async () => {
  await DB.sincronizarSupabase();
  DB.state().presencas = [];
  const qr = await DB.checkinRemoto('A1', 'FCI-ABCD-1234', 'qr');
  verificar('QR encaminha identificador, método e UUID da atividade', qr.ok &&
    chamadas[0][0] === 'registrar_presenca_inscrito' && chamadas[0][1].p_atividade === 'uuid-a1' &&
    chamadas[0][1].p_identificador === 'FCI-ABCD-1234' && chamadas[0][1].p_metodo === 'qr');
  verificar('QR só confirma a linha relida pelo ID retornado', qr.presenca?.bancoId === 'uuid-p1');
  const nfc = await DB.checkinRemoto('A1', ' 04:AA:BB:CC ', 'nfc');
  const argsNfc = chamadas.at(-1)[1];
  verificar('NFC envia o serial sem trocar por um código de inscrição', nfc.ok &&
    argsNfc.p_identificador === '04:AA:BB:CC' && argsNfc.p_metodo === 'nfc' &&
    argsNfc.p_ignorar_janela === false && !('p_usuario' in argsNfc));
  const manual = await DB.checkinRemoto('A1', 'RA-TESTE', 'manual', 'U1', { ignorarJanela: true });
  verificar('manual envia RA e a opção de janela', manual.ok && chamadas.at(-1)[1].p_metodo === 'manual' &&
    chamadas.at(-1)[1].p_identificador === 'RA-TESTE' && chamadas.at(-1)[1].p_ignorar_janela === true);
  const antes = DB.state().presencas.length;
  const duplicada = await DB.checkinRemoto('A1', 'FCI-ABCD-1234', 'qr');
  const negada = await DB.checkinRemoto('A1', 'OUTRO-USUARIO', 'qr');
  const offline = await DB.checkinRemoto('A1', 'SEM-REDE', 'qr');
  verificar('duplicidade não cria presença adicional', !duplicada.ok && /já registrada/.test(duplicada.msg));
  verificar('recusa de autorização não grava presença local', !negada.ok && negada.msg === 'Sem autorização');
  verificar('falha de rede não grava presença local', !offline.ok && /Conexão/.test(offline.msg) &&
    DB.state().presencas.length === antes);
  const presenca = DB.state().presencas[0];
  verificar('presença do Supabase é vinculada aos IDs locais', presenca.atividadeId === 'A1' && presenca.usuarioId === 'U1');
  verificar('validação remota atualiza a presença local',
    (await DB.validarPresencaRemota(presenca.id)).ok && DB.state().presencas[0].validada);
  const dados = { nome: ' Pessoa Avulsa ', email: '', ra: ' RA-TESTE ' };
  const avulso = await DB.registrarParticipanteAvulsoRemoto('A1', dados, 'U1', { ignorarJanela: true });
  const [rpc, args] = chamadas.at(-1);
  verificar('avulso envia os argumentos esperados', avulso.ok &&
    rpc === 'registrar_presenca_avulso' && args.p_atividade === 'uuid-a1' && args.p_nome === 'Pessoa Avulsa' &&
    args.p_email === null && args.p_ra === 'RA-TESTE' && args.p_ignorar_janela && !('p_operador' in args));
  const registrada = DB.presencasDaAtividade('A1').find(p => p.bancoId === 'uuid-avulso');
  verificar('avulso aparece na atividade sem inscrição ou conta',
    registrada?.avulso.nome === 'Pessoa Avulsa' && !registrada.inscricaoId && !registrada.usuarioId);
  recusarAvulso = true;
  const anteriores = DB.state().presencas.length;
  const recusada = await DB.registrarParticipanteAvulsoRemoto('A1', dados, 'U1');
  verificar('recusa do banco não cria presença local', recusada.ok === false && recusada.msg === 'Sem permissão na atividade' && DB.state().presencas.length === anteriores);
  const antesInvalida = chamadas.length;
  verificar('identificação inválida não chama o banco',
    !(await DB.registrarParticipanteAvulsoRemoto('A1', { nome: 'Pessoa' }, 'U1')).ok && chamadas.length === antesInvalida);
  DB.state().presencas.push({ id: 'local-teste' });
  await DB.recarregarPresencas();
  verificar('recarregar preserva entradas locais e não duplica remotas',
    DB.state().presencas.filter(p => p.bancoId === 'uuid-avulso').length === 1 &&
    DB.state().presencas.some(p => p.id === 'local-teste'));
  autenticado = false;
  await DB.recarregarPresencas();
  verificar('sem sessão, são removidas as presenças remotas',
    DB.state().presencas.length === 1 && DB.state().presencas[0].id === 'local-teste');
  console.log(aprovacoes + ' aprovados, 0 falhas');
})().catch(erro => {
  console.error('✗ ' + erro.message);
  console.log(aprovacoes + ' aprovados, 1 falha');
  process.exitCode = 1;
});
