/* Sessão do navegador com cliente Supabase simulado e armazenamento em memória. */
load('testes/_carregar.js');
carregarDominio();

let sessao = null;
let gravacoes = 0;
let gravacoesLocais = 0;
let aprovacoes = 0;
let ultimoLogout;
const verificar = (nome, condicao) => {
  if (!condicao) throw new Error(nome);
  aprovacoes++;
};

globalThis.App = { render() {}, verificarPresenca() {}, ehProfessor: () => true };
globalThis.UI = { toast() {} };
globalThis.location = { hash: '#/admin/eventos' };
globalThis.setTimeout = () => {};
globalThis.localStorage = { getItem: () => null, setItem: () => { gravacoesLocais++; } };
const estado = DB.state();
const usuario = { id: 'PROF', nome: 'Professora Teste', authUserId: 'auth-prof', perfil: 'professor' };
estado.usuarios = [usuario];
DB.agendarGravacaoSupabase = async () => { gravacoes++; };
DB.sincronizarSupabase = async () => ({ ok: true });
globalThis.supabaseClient = { auth: {
  getUser: async () => ({ data: { user: sessao } }),
  signInWithPassword: async ({ email, password }) => {
    sessao = email === 'prof@example.test' && password === 'teste' ? { id: usuario.authUserId } : null;
    return sessao ? { data: { user: sessao } } : { error: { message: 'Credenciais inválidas' } };
  },
  signOut: async opcoes => { ultimoLogout = opcoes; sessao = null; return {}; }
} };
load('js/app/sessao.js');

(async () => {
  estado.sessaoId = usuario.id;
  verificar('sessão local antiga não autentica ninguém', !(await App.restaurarSessao()) && !estado.sessaoId);
  sessao = { id: 'auth-sem-perfil' };
  verificar('sessão sem perfil vinculado é rejeitada', !(await App.restaurarSessao()) && !App.usuario);
  verificar('login inválido é rejeitado', !(await App.entrarComSupabase('prof@example.test', 'errado')).ok);
  verificar('login válido associa o perfil e a sessão',
    (await App.entrarComSupabase(' PROF@example.test ', 'teste')).ok && App.usuario === usuario && estado.sessaoId === usuario.id);
  App.usuario = null;
  estado.sessaoId = null;
  verificar('restauração pela identidade do Supabase', (await App.restaurarSessao()) === usuario);
  await App.sair();
  verificar('logout local encerra a sessão e limpa o estado', ultimoLogout.scope === 'local' && !sessao && !App.usuario && !estado.sessaoId);
  await DB.aguardarPersistencia();
  verificar('login, restauração e logout salvam apenas a sessão local', gravacoesLocais > 0 && gravacoes === 0);
  console.log(aprovacoes + ' aprovados, 0 falhas');
})().catch(erro => {
  console.error('✗ ' + erro.message);
  console.log(aprovacoes + ' aprovados, 1 falha');
  process.exitCode = 1;
});
