/* Liberação do voluntário para validar presença gravada no Supabase (tabela voluntario_presenca). */
load('testes/_carregar.js');
carregarDominio();
load('js/infra/sincronizacao-escritas.js');
load('js/infra/sincronizacao.js');
load('js/infra/inscricoes-remoto.js');
load('js/infra/voluntarios-remoto.js');

globalThis.localStorage = { getItem: () => null, setItem() {} };
const tabelas = {
  usuario: [
    { id: 'uuid-prof', legacy_id: 'P1', nome: 'Professora', perfil: 'professor', auth_user_id: 'auth-prof' },
    { id: 'uuid-vol', legacy_id: 'AL1', nome: 'Aluna Voluntária', perfil: 'aluno' },
    { id: 'uuid-outro', legacy_id: 'AL2', nome: 'Aluno Comum', perfil: 'aluno' }
  ],
  local: [{ id: 'uuid-l1', legacy_id: 'L1', tipo: 'fisico' }],
  evento: [{ id: 'uuid-e1', legacy_id: 'E1', titulo: 'Semana', responsavel_id: 'uuid-prof' }],
  atividade: [{ id: 'uuid-a1', legacy_id: 'A1', evento_id: 'uuid-e1', local_id: 'uuid-l1' }],
  voluntario_presenca: []
};
const chamadas = [];
let falha = null;
let aprovacoes = 0;
function verificar(nome, passou) {
  if (!passou) throw new Error(nome);
  aprovacoes++;
}
const resposta = dados => {
  const r = falha ? { data: null, error: falha } : { data: dados, error: null };
  return { then: (ok, ruim) => Promise.resolve(r).then(ok, ruim), order: async () => r };
};

globalThis.supabaseClient = {
  auth: { getUser: async () => ({ data: { user: { id: 'auth-prof' } } }) },
  from: tabela => ({
    select: () => resposta(tabelas[tabela] || []),
    insert: linha => {
      chamadas.push(['insert', tabela, linha]);
      if (!falha) {
        if (tabelas[tabela].some(x => x.evento_id === linha.evento_id && x.usuario_id === linha.usuario_id))
          return Promise.resolve({ error: { code: '23505', message: 'duplicate key' } });
        tabelas[tabela].push(Object.assign({ ativado_em: '2026-12-07T10:00:00-03:00' }, linha));
      }
      return resposta(null);
    },
    delete: () => {
      const filtros = {};
      const consulta = {
        eq(coluna, valor) { filtros[coluna] = valor; return consulta; },
        then(ok, ruim) {
          chamadas.push(['delete', tabela, Object.assign({}, filtros)]);
          if (!falha) tabelas[tabela] = tabelas[tabela].filter(x =>
            !Object.keys(filtros).every(k => x[k] === filtros[k]));
          return resposta(null).then(ok, ruim);
        }
      };
      return consulta;
    }
  }),
  rpc: async () => ({ data: { ok: true } })
};

(async () => {
  await DB.sincronizarSupabase();
  const s = DB.state();
  s.voluntarios = [{ id: 'V1', eventoId: 'E1', usuarioId: 'AL1', funcao: 'Recepção', horas: 2, tipo: 'ac' }];
  s.validadoresPresenca = [];

  const negado = await DB.definirValidacaoPresencaRemota('E1', 'AL1', true, 'AL2');
  verificar('aluno não libera e o banco nem é chamado', !negado.ok && chamadas.length === 0);
  const semVinculo = await DB.definirValidacaoPresencaRemota('E1', 'AL2', true, 'P1');
  verificar('quem não é voluntário do evento não chega ao banco', !semVinculo.ok && chamadas.length === 0);

  const ligou = await DB.definirValidacaoPresencaRemota('E1', 'AL1', true, 'P1');
  const [op, tabela, linha] = chamadas.at(-1);
  verificar('ligar insere a linha com os UUIDs do banco', ligou.ok && op === 'insert' &&
    tabela === 'voluntario_presenca' && linha.evento_id === 'uuid-e1' &&
    linha.usuario_id === 'uuid-vol' && linha.ativado_por === 'uuid-prof');
  verificar('ligar vale na tela depois da confirmação', DB.validaPresenca('E1', 'AL1') && DB.podeValidarPresenca('AL1', 'A1'));

  s.validadoresPresenca = [];
  const repetido = await DB.definirValidacaoPresencaRemota('E1', 'AL1', true, 'P1');
  verificar('linha que já existe no banco conta como liberada', repetido.ok && DB.validaPresenca('E1', 'AL1'));

  s.validadoresPresenca = [];
  const lidos = await DB.recarregarValidadoresPresenca();
  verificar('recarga traduz os UUIDs para os IDs da tela', lidos.length === 1 && lidos[0].eventoId === 'E1' &&
    lidos[0].usuarioId === 'AL1' && lidos[0].ativadoPor === 'P1' && DB.validaPresenca('E1', 'AL1'));

  tabelas.voluntario_presenca.push({ evento_id: 'uuid-evento-apagado', usuario_id: 'uuid-vol', ativado_por: null });
  verificar('linha de evento que a tela não conhece é ignorada', (await DB.recarregarValidadoresPresenca()).length === 1);
  tabelas.voluntario_presenca.pop();

  falha = { code: '42501', message: 'new row violates row-level security policy' };
  const antes = chamadas.length;
  const recusado = await DB.definirValidacaoPresencaRemota('E1', 'AL1', false, 'P1');
  verificar('recusa do banco não altera a tela', !recusado.ok && /permissão/.test(recusado.msg) &&
    chamadas.length === antes + 1 && DB.validaPresenca('E1', 'AL1'));
  falha = { code: 'PGRST205', message: "Could not find the table 'public.voluntario_presenca' in the schema cache" };
  const semTabela = await DB.definirValidacaoPresencaRemota('E1', 'AL1', false, 'P1');
  verificar('banco sem a tabela aponta a migration', !semTabela.ok && /20261207_voluntario_valida_presenca\.sql/.test(semTabela.msg));
  let erroRecarga = null;
  try { await DB.recarregarValidadoresPresenca(); } catch (e) { erroRecarga = e; }
  verificar('falha na recarga preserva a lista em memória', !!erroRecarga && DB.validaPresenca('E1', 'AL1'));
  falha = null;

  const desligou = await DB.definirValidacaoPresencaRemota('E1', 'AL1', false, 'P1');
  const [opDel, , filtros] = chamadas.at(-1);
  verificar('desligar apaga a linha certa', desligou.ok && opDel === 'delete' &&
    filtros.evento_id === 'uuid-e1' && filtros.usuario_id === 'uuid-vol' && tabelas.voluntario_presenca.length === 0);
  verificar('desligar vale na hora', !DB.validaPresenca('E1', 'AL1'));

  await DB.definirValidacaoPresencaRemota('E1', 'AL1', true, 'P1');
  DB.removerVoluntario('V1');
  await new Promise(r => setTimeout(r, 0));
  verificar('remover o voluntário retira a liberação também no banco',
    !DB.validaPresenca('E1', 'AL1') && tabelas.voluntario_presenca.length === 0);

  console.log(aprovacoes + ' aprovados, 0 falhas');
})().catch(e => { console.log('✗ ' + e.message); process.exitCode = 1; });
