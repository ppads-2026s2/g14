
/* ============================================================
   Sessão do PPADS integrada ao Supabase Auth
   ============================================================ */

Object.assign(App, {

  async entrarComCredenciais(email, senha) {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email: String(email || '').trim(),
        password: senha
      });

    if (error || !data?.user) {
      return {
        ok: false,
        msg: 'E-mail ou senha inválidos, ou conta não confirmada.'
      };
    }

    try {
      await DB.sincronizarSupabase();
    } catch (erro) {
      await supabaseClient.auth.signOut();

      return {
        ok: false,
        msg: 'Falha ao carregar usuários: ' + erro.message
      };
    }

    const pessoa = DB.state().usuarios.find(
      u => u.authUserId === data.user.id
    );

    if (!pessoa) {
      await supabaseClient.auth.signOut();

      return {
        ok: false,
        msg: 'Conta autenticada, mas não vinculada a um usuário do PPADS.'
      };
    }

    try {
      await DB.recarregarPresencas();
    } catch (erro) {
      await supabaseClient.auth.signOut();

      return {
        ok: false,
        msg: erro.message
      };
    }

    this.entrar(pessoa.id);

    return {
      ok: true,
      usuario: pessoa
    };
  },

  async restaurarSessao() {
    const { data, error } =
      await supabaseClient.auth.getUser();

    if (error || !data?.user) {
      this.usuario = null;
      DB.state().sessaoId = null;
      DB.state().presencas = [];
      this.render();
      return;
    }

    try {
      await DB.sincronizarSupabase();

      const pessoa = DB.state().usuarios.find(
        u => u.authUserId === data.user.id
      );

      if (!pessoa) {
        await supabaseClient.auth.signOut();

        this.usuario = null;
        DB.state().sessaoId = null;
        DB.state().presencas = [];
        this.render();

        UI.toast(
          'Conta sem vínculo com um usuário do PPADS.',
          'warn'
        );
        return;
      }

      await DB.recarregarPresencas();

      this.usuario = pessoa;
      DB.state().sessaoId = pessoa.id;

      this.render();

    } catch (erro) {
      this.usuario = null;
      DB.state().sessaoId = null;
      DB.state().presencas = [];
      this.render();

      UI.toast(
        'Falha ao restaurar sessão: ' + erro.message,
        'danger'
      );
    }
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
      'Bem-vindo(a), ' +
      this.usuario.nome.split(' ')[0] + '!',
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

  async sair() {
    const { error } =
      await supabaseClient.auth.signOut();

    if (error) {
      UI.toast(
        'Não foi possível encerrar a sessão: ' +
        error.message,
        'danger'
      );
      return;
    }

    this.usuario = null;
    DB.state().sessaoId = null;
    DB.state().presencas = [];
    DB.save();

    this.alertaDispensado = {};
    this.render();
  }

});
