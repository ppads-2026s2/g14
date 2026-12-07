
/* ============================================================
   sessao.js — Sessão: entrar (US01) e sair
   ============================================================ */

Object.assign(App, {

  /*
   * Reconcilia a sessão local com a identidade confirmada pelo Supabase.
   * Um sessaoId salvo no navegador nunca é prova de autenticação.
   * Chamar após DB.load() e DB.sincronizarSupabase().
   */
  async restaurarSessao() {
    this.usuario = null;
    DB.state().sessaoId = null;
    DB.limparPresencasRemotas?.();
    DB.saveLocal();

    const { data, error } = await supabaseClient.auth.getUser();
    if (error || !data?.user?.id) return null;

    const usuario = DB.state().usuarios.find(
      u => u.authUserId === data.user.id
    );

    if (!usuario) return null;

    this.usuario = usuario;
    DB.state().sessaoId = usuario.id;
    DB.saveLocal();
    if (DB.recarregarPresencas) {
      try {
        await DB.recarregarPresencas();
      } catch (erro) {
        UI.toast('Não foi possível carregar presenças do Supabase.', 'warn', erro.message);
      }
    }
    // Voluntários liberados para validar presença: define o menu e as rotas do aluno.
    if (DB.recarregarValidadoresPresenca) {
      try {
        await DB.recarregarValidadoresPresenca();
      } catch (erro) {
        console.warn('Voluntários que validam presença não foram carregados:', erro.message);
      }
    }
    return usuario;
  },

  /* Autenticação real pelo Supabase */
  async entrarComSupabase(email, senha) {
    try {
      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email: String(email || '').trim().toLowerCase(),
          password: senha
        });

      if (error || !data?.user) {
        return {
          ok: false,
          msg: 'E-mail ou senha inválidos, ou conta não confirmada.'
        };
      }

      // Atualiza os dados dos usuários no sistema.
      await DB.sincronizarSupabase();

      // O perfil vem exclusivamente da conta verificada pelo Supabase.
      const usuario = await this.restaurarSessao();

      if (!usuario) {
        await supabaseClient.auth.signOut({ scope: 'local' });

        return {
          ok: false,
          msg: 'Conta sem perfil vinculado ao PPADS.'
        };
      }

      const entrou = await this.entrar(usuario.id);
      if (!entrou) {
        return { ok: false, msg: 'Não foi possível validar o perfil autenticado.' };
      }

      return {
        ok: true,
        usuario
      };

    } catch (erro) {
      await supabaseClient.auth.signOut({ scope: 'local' });

      this.usuario = null;
      DB.state().sessaoId = null;
      DB.saveLocal();

      return {
        ok: false,
        msg: 'Não foi possível concluir o login: ' + erro.message
      };
    }
  },

  /** US01 — entrada por credenciais institucionais. */

  async entrar(uId) {
    // Também protege chamadas diretas a App.entrar() realizadas no navegador.
    const { data, error } = await supabaseClient.auth.getUser();
    const usuario = DB.usuario(uId);
    if (error || !data?.user?.id || !usuario ||
        usuario.authUserId !== data.user.id) {
      // Recarrega o verdadeiro perfil, caso haja sessão Supabase válida.
      await this.restaurarSessao();
      this.render();
      return false;
    }

    this.usuario = usuario;
    DB.state().sessaoId = usuario.id;
    DB.saveLocal();

    this.aba = null;
    this.alertaDispensado = {};

    if (!DB.perfilValido(this.usuario)) {
      this.render();
      return true;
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
    return true;
  },


  async sair() {
    try {
      const { error } = await supabaseClient.auth.signOut({
        scope: 'local'
      });

      if (error) {
        UI.toast('Não foi possível encerrar a sessão.', 'danger');
        return;
      }

      this.usuario = null;
      DB.state().sessaoId = null;
      DB.saveLocal();

      DB.limparPresencasRemotas?.();
      UI.limparAvisoPersistencia?.();
      this.alertaDispensado = {};
      this.render();

    } catch (erro) {
      console.error('Erro ao encerrar sessão:', erro);
      UI.toast('Erro ao sair do sistema.', 'danger');
    }
  }
});
