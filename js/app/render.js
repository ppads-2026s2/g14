/* ============================================================
   render.js — Renderização da tela atual e inicialização da aplicação
   ============================================================ */

Object.assign(App, {
  /* ---------- render ---------- */
  render(preservarFoco) {
    const raiz = document.getElementById('root');
    const focado = preservarFoco && document.activeElement ? document.activeElement.id : null;
    const posCursor = focado && document.activeElement.selectionStart;

    if (!this.usuario) { raiz.innerHTML = telaLogin(); montarLogin(raiz); return; }

    /* US01 — autenticado, mas sem perfil associado: acesso restrito até um
       Administrador regularizar o cadastro. */
    if (!DB.perfilValido(this.usuario)) { raiz.innerHTML = telaSemPerfil(this.usuario); montarSemPerfil(raiz); return; }

    let { nome, params } = this.rota();
    const permitidas = this.rotasPermitidas();
    if (permitidas && !permitidas.includes(nome)) {
      UI.toast('Seu perfil não tem acesso a esta área.', 'warn',
        this.usuario.perfil === 'organizador'
          ? 'Esta função é do Administrador/Gestor.' : 'Área administrativa.');
      nome = this.usuario.perfil === 'aluno' ? 'catalogo' : 'admin_eventos';
    }
    const fabrica = Views[nome];
    if (!fabrica) { raiz.innerHTML = layout(UI.vazio('🧭', 'Página não encontrada'), { titulo: 'Ops' }); return; }

    const v = fabrica(params || {});
    const conteudo = typeof v.html === 'function' ? v.html() : v.html;
    raiz.innerHTML = layout(conteudo, v);

    // Ações da tela (v.acoes) ficam no cabeçalho, fora de #conteudo: o mount precisa da raiz inteira.
    if (v.mount) v.mount(raiz);
    ligarNavegacao(raiz);
    this.verificarPresenca();

    if (focado) {
      const el = document.getElementById(focado);
      if (el) { el.focus(); if (posCursor != null && el.setSelectionRange) try { el.setSelectionRange(posCursor, posCursor); } catch (e) {} }
    }
  },

  iniciar() {
    DB.load();
    // US17 — atividades já encerradas recebem seus certificados automaticamente.
    DB.emitirCertificadosAutomaticos();
    const s = DB.state();
    if (s.sessaoId) this.usuario = DB.usuario(s.sessaoId);
    window.addEventListener('hashchange', () => { this.aba = null; this.render(); });
    this.iniciarVigia();
    this.render();
  }
});
