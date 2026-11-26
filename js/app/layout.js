/* ============================================================
   layout.js — Layout com barra lateral, cabeçalho e ligação da navegação
   ============================================================ */

/* ============================================================
   Layout com barra lateral
   ============================================================ */
function layout(conteudo, v) {
  const u = App.usuario;
  const atual = location.hash || '#/catalogo';
  const naoLidos = DB.avisosNaoLidos(u.id).length;
  const pendPresenca = App.pendenciasDePresenca().length;

  let nav = '';
  App.menu().forEach(gp => {
    nav += '<div class="nav-group"><span>' + UI.esc(gp.g) + '</span>';
    gp.itens.forEach(it => {
      const ativo = atual === it.r || atual.indexOf(it.r) === 0;
      let contagem = '';
      if (it.r === '#/avisos' && naoLidos) contagem = '<span class="count alerta">' + naoLidos + '</span>';
      if (it.r === '#/minhas') {
        const n = DB.inscricoesDoUsuario(u.id).filter(i => i.status === 'confirmada').length;
        if (n) contagem = '<span class="count' + (pendPresenca ? ' alerta' : '') + '">' + n + '</span>';
      }
      if (it.r === '#/admin/checkin' && App.pode('presencas')) {
        const p = DB.state().presencas.filter(x => !x.validada).length;
        if (p) contagem = '<span class="count alerta">' + p + '</span>';
      }
      nav += '<a href="' + it.r + '" class="' + (ativo ? 'active' : '') + '"><span class="ico">' + it.ic + '</span>' +
        UI.esc(it.t) + contagem + '</a>';
    });
    nav += '</div>';
  });

  const perfilRotulo = { professor: 'Administrador / Gestor', organizador: 'Organizador / Equipe de apoio',
                         aluno: 'Aluno(a) — participante' }[u.perfil];
  const simulado = !!DB.state().relogio;

  return '<div class="app">' +
    '<aside class="sidebar no-print">' +
      '<div class="brand"><div class="mark"><div class="logo">FCI</div>' +
        '<div><div class="t1">Eventos &amp; Auditórios</div><div class="t2">Faculdade de Computação e Informática</div></div></div></div>' +
      '<nav class="nav">' + nav +
        //'<div class="nav-group"><span>Protótipo</span>' +
        //'//<a href="#" id="btnReset"><span class="ico">↺</span>Restaurar demonstração</a></div>' +
      '</nav>' +
      '<div class="session"><div class="who"><div class="avatar">' + UI.iniciais(u.nome) + '</div>' +
        '<div><div class="nm">' + UI.esc(u.nome) + '</div><div class="rl">' + UI.esc(perfilRotulo) + '</div></div></div>' +
        '<button id="btnSair">Trocar de perfil</button></div>' +
    '</aside>' +
    '<div class="menu-fundo no-print"></div>' +
    '<div class="main">' +
      '<header class="topbar no-print">' +
        '<button class="menu-toggle" id="btnMenu" type="button" aria-label="Abrir o menu" aria-expanded="false">☰</button>' +
        '<div><div class="crumb">' + UI.esc(v.crumb || '') + '</div><h1>' + UI.esc(v.titulo || '') + '</h1></div>' +
        '<div class="actions">' +
          '<button class="relogio ' + (simulado ? 'simulado' : '') + '" id="btnRelogio" title="Simular outro horário">' +
            '<span>🕐</span><span class="pt" id="relogioTxt">' + UI.esc(textoRelogio()) + '</span>' +
            (simulado ? '<span class="badge warn" style="padding:0 6px">simulado</span>' : '') + '</button>' +
          (v.acoes || '') +
        '</div>' +
      '</header>' +
      '<div class="content" id="conteudo">' +
        (v.sub ? '<p class="muted" style="margin:-6px 0 20px;max-width:72ch;font-size:13px">' + UI.esc(v.sub) + '</p>' : '') +
        conteudo +
      '</div>' +
    '</div></div>';
}

function ligarNavegacao(raiz) {
  raiz.querySelectorAll('[data-ir]').forEach(el => {
    el.onclick = (e) => { if (e.target.closest('a,button')) return; App.ir(el.dataset.ir); };
    /* o cartão inteiro é clicável: precisa ser alcançável e acionável pelo teclado também */
    if (!el.hasAttribute('tabindex')) { el.tabIndex = 0; el.setAttribute('role', 'link'); }
    el.onkeydown = (e) => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); App.ir(el.dataset.ir); } };
  });
  const menu = document.getElementById('btnMenu');
  const app = raiz.querySelector('.app');
  if (menu && app) {
    const alternar = aberto => { app.classList.toggle('menu-aberto', aberto); menu.setAttribute('aria-expanded', aberto ? 'true' : 'false'); };
    menu.onclick = () => alternar(!app.classList.contains('menu-aberto'));
    const fundo = raiz.querySelector('.menu-fundo');
    if (fundo) fundo.onclick = () => alternar(false);
  }
  UI.acessibilizar(raiz);
  const sair = document.getElementById('btnSair');
  if (sair) sair.onclick = () => App.sair();
  const rel = document.getElementById('btnRelogio');
  if (rel) rel.onclick = () => modalRelogio();
  const reset = document.getElementById('btnReset');
  if (reset) reset.onclick = (e) => {
    e.preventDefault();
    UI.confirmar('Restaurar dados de demonstração',
      'As alterações feitas neste navegador serão descartadas e a base de exemplo volta ao estado inicial.',
      async () => {
        try {
          // A restauração dos dados locais não pode forjar outro login.
          await DB.aguardarPersistencia().catch(() => {});
          const { entidades } = await DB.sincronizarSupabase({ descartarPendencias: true });
          DB.reset(entidades);
          UI.limparAvisoPersistencia();
          App.usuario = null;
          DB.state().sessaoId = null;
          DB.saveLocal();
          await App.restaurarSessao();
          App.alertaDispensado = {};
          App.render();
          UI.toast('Dados restaurados.', 'ok');

          // Inscrições vivem no Supabase: a base local não as substitui.
          await DB.recarregarInscricoes();
          App.render();
        } catch (erro) {
          App.usuario = null;
          DB.state().sessaoId = null;
          DB.saveLocal();
          App.render();
          UI.toast('Não foi possível restaurar e validar a sessão.', 'danger',
            erro && erro.message);
        }
      }, 'Restaurar', true);
  };
}
