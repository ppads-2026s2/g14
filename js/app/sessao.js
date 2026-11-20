
/* ============================================================
   sessao.js — Sessão: entrar (US01) e sair
   ============================================================ */

Object.assign(App, {
  /** US01 — entrada por credenciais institucionais. */
  entrarComCredenciais(email, senha) {
    const r = DB.autenticar(email, senha);
    if (!r.ok) return r;
    this.entrar(r.usuario.id);
    return r;
  },

  entrar(uId) {
    this.usuario = DB.usuario(uId);
    DB.state().sessaoId = uId;
    DB.save();

    this.aba = null;
    this.alertaDispensado = {};

    if (!DB.perfilValido(this.usuario)) {
      this.render();
      return;
    }

    const inicial = this.usuario.perfil === 'aluno'
      ? '#/catalogo'
      : '#/admin/eventos';

    if (location.hash === inicial) {
      this.render();
    } else {
      location.hash = inicial;
    }

    const naoLidos = DB.avisosNaoLidos(uId);

    UI.toast(
      'Bem-vindo(a), ' + this.usuario.nome.split(' ')[0] + '!',
      'ok',
      this.usuario.cargo
    );

    if (naoLidos.length && !this.ehProfessor()) {
      setTimeout(() => UI.toast(
        naoLidos.length + ' aviso(s) não lido(s)',
        'info',
        naoLidos[0].titulo
      ), 900);
    }

    setTimeout(() => this.verificarPresenca(), 1200);
  },

  sair() {
    this.usuario = null;
    DB.state().sessaoId = null;
    DB.save();

    this.alertaDispensado = {};
    this.render();
  }
});
