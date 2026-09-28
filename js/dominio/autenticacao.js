/* ============================================================
   autenticacao.js — US01 — autenticação e validação de perfil.
   ============================================================ */
(function (DB) {
  const { state } = DB;

  /* ============================================================
     US01 — Autenticação
     Protótipo: uma senha única de demonstração. A mensagem de erro é
     sempre a mesma, sem revelar se o problema foi o usuário ou a senha.
     ============================================================ */
  const SENHA_DEMO = 'mackenzie';
  const PERFIS_VALIDOS = ['aluno', 'organizador', 'professor'];

  function autenticar(email, senha) {
    const e = String(email || '').trim().toLowerCase();
    const u = state().usuarios.find(x => (x.email || '').toLowerCase() === e);
    if (!u || String(senha || '') !== SENHA_DEMO)
      return { ok: false, msg: 'E-mail ou senha inválidos.' };
    return { ok: true, usuario: u, semPerfil: !perfilValido(u) };
  }
  const perfilValido = u => !!u && PERFIS_VALIDOS.indexOf(u.perfil) >= 0;

  Object.assign(DB, {
    SENHA_DEMO, autenticar, perfilValido
  });
})(DB);
